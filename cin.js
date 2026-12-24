/* CIN / LLPIN parsing. No DOM code here, so it can be tested with plain Node.
 *
 * CIN:   L  17110  MH  1973  PLC  019786   (21 characters)
 *        |    |     |    |    |     └ registration number
 *        |    |     |    |    └ company type
 *        |    |     |    └ year of incorporation
 *        |    |     └ state / Registrar (RoC) code
 *        |    └ industry code
 *        └ L = listed, U = unlisted
 * LLPIN: AAA-1234
 */
(function (root) {
  'use strict';

  const STATES = {
    AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh',
    AS: 'Assam', BR: 'Bihar', CH: 'Chandigarh', CT: 'Chhattisgarh', DD: 'Daman and Diu',
    DL: 'Delhi', DN: 'Dadra and Nagar Haveli', GA: 'Goa', GJ: 'Gujarat', HP: 'Himachal Pradesh',
    HR: 'Haryana', JH: 'Jharkhand', JK: 'Jammu and Kashmir', KA: 'Karnataka', KL: 'Kerala',
    LD: 'Lakshadweep', LH: 'Ladakh', MH: 'Maharashtra', ML: 'Meghalaya', MN: 'Manipur',
    MP: 'Madhya Pradesh', MZ: 'Mizoram', NL: 'Nagaland', OD: 'Odisha', OR: 'Odisha',
    PB: 'Punjab', PY: 'Puducherry', RJ: 'Rajasthan', SK: 'Sikkim', TG: 'Telangana',
    TN: 'Tamil Nadu', TR: 'Tripura', TS: 'Telangana', UP: 'Uttar Pradesh',
    UR: 'Uttarakhand', UT: 'Uttarakhand', WB: 'West Bengal',
    // Codes that name a specific Registrar office rather than the state
    PN: 'Maharashtra', TZ: 'Tamil Nadu',
    DC: 'Delhi', MR: 'Maharashtra', ME: 'Maharashtra', UW: 'Uttar Pradesh', WR: 'West Bengal'
  };

  const REGISTRARS = {
    PN: 'RoC Pune', TZ: 'RoC Coimbatore', DC: 'RoC Delhi-II', MR: 'RoC Mumbai-II',
    ME: 'RoC Nagpur', UW: 'RoC Uttar Pradesh-II', WR: 'RoC Kolkata-II'
  };

  const TYPES = {
    PLC: 'Public limited company',
    PTC: 'Private limited company',
    OPC: 'One Person Company',
    GOI: 'Central Government company',
    SGC: 'State Government company',
    NPL: 'Not-for-profit company (Section 8)',
    FLC: 'Public company, subsidiary of a foreign company',
    FTC: 'Private company, subsidiary of a foreign company',
    GAP: 'Public company limited by guarantee',
    GAT: 'Private company limited by guarantee',
    ULL: 'Public company with unlimited liability',
    ULT: 'Private company with unlimited liability'
  };

  const PARTS = [
    { key: 'listing', label: 'Listing', start: 0, end: 1 },
    { key: 'industry', label: 'Industry code', start: 1, end: 6 },
    { key: 'state', label: 'State', start: 6, end: 8 },
    { key: 'year', label: 'Year', start: 8, end: 12 },
    { key: 'type', label: 'Type', start: 12, end: 15 },
    { key: 'number', label: 'Reg. number', start: 15, end: 21 }
  ];

  const TO_DIGIT = { O: '0', I: '1' };
  const TO_LETTER = { 0: 'O', 1: 'I' };

  function ordinalRange(start, end) {
    return end - start === 1 ? `Character ${start + 1}` : `Characters ${start + 1}–${end}`;
  }

  /* Remove things that come along when copying from PDFs, Excel or WhatsApp. */
  function clean(raw) {
    const notes = [];
    let s = String(raw).normalize('NFKC')
      .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .trim();

    const unwrapped = s.replace(/^["'`]+|["'`.,;]+$/g, '').trim();
    if (unwrapped !== s) notes.push('Ignored punctuation around the number.');
    s = unwrapped;

    const upper = s.toUpperCase();
    if (upper !== s) notes.push('Converted to capital letters.');
    return { value: upper, notes };
  }

  function parseLLPIN(value, notes) {
    const compact = value.replace(/\s+/g, '');
    if (compact !== value) notes.push('Removed spaces.');
    const errors = [];
    if (/^[A-Z]{3}-0000$/.test(compact)) {
      errors.push('The four digits cannot all be zero.');
    }
    return {
      kind: 'LLP', value: compact, valid: errors.length === 0,
      errors, warnings: [], notes, suggestion: null
    };
  }

  function parseCIN(value, notes, currentYear) {
    const compact = value.replace(/[\s-]+/g, '');
    if (compact !== value) notes.push('Removed spaces or hyphens.');

    const result = {
      kind: 'Company', value: compact, valid: false, errors: [], warnings: [],
      notes, suggestion: null, badChars: []
    };

    const stray = [...compact].filter((c) => !/[A-Z0-9]/.test(c));
    if (stray.length) {
      result.errors.push(`Contains characters a CIN never has: ${[...new Set(stray)].join(' ')}`);
    }

    if (compact.length !== 21) {
      const diff = Math.abs(21 - compact.length);
      result.errors.push(
        `A CIN has exactly 21 characters. This has ${compact.length}, ` +
        `${diff} too ${compact.length < 21 ? 'few' : 'many'}.`
      );
      return result;
    }

    // Look-alike characters: build a corrected candidate, position by position.
    const digitAt = (i) => (i >= 1 && i <= 5) || (i >= 8 && i <= 11) || i >= 15;
    const fixed = [...compact].map((c, i) =>
      (digitAt(i) ? TO_DIGIT[c] : TO_LETTER[c]) || c).join('');

    const get = (key) => {
      const p = PARTS.find((x) => x.key === key);
      return { text: compact.slice(p.start, p.end), ...p };
    };
    const fail = (p, message) => {
      result.errors.push(`${ordinalRange(p.start, p.end)}: ${message}`);
      for (let i = p.start; i < p.end; i++) result.badChars.push(i);
    };

    const listing = get('listing');
    if (listing.text === 'L') result.listed = true;
    else if (listing.text === 'U') result.listed = false;
    else fail(listing, `must be L (listed) or U (unlisted), not "${listing.text}".`);

    const industry = get('industry');
    if (/^\d{5}$/.test(industry.text)) result.industry = industry.text;
    else fail(industry, `the industry code must be 5 digits, not "${industry.text}".`);

    const state = get('state');
    if (STATES[state.text]) {
      result.state = STATES[state.text];
      result.registrar = REGISTRARS[state.text] || null;
    } else fail(state, `"${state.text}" is not a known state code.`);

    const year = get('year');
    if (!/^\d{4}$/.test(year.text)) {
      fail(year, `the year must be 4 digits, not "${year.text}".`);
    } else if (+year.text > currentYear) {
      fail(year, `${year.text} is in the future.`);
    } else if (+year.text < 1850) {
      fail(year, `${year.text} is before company registration began in India.`);
    } else result.year = +year.text;

    const type = get('type');
    if (TYPES[type.text]) {
      result.typeCode = type.text;
      result.type = TYPES[type.text];
    } else fail(type, `"${type.text}" is not a known company type.`);

    const number = get('number');
    if (!/^\d{6}$/.test(number.text)) {
      fail(number, `the registration number must be 6 digits, not "${number.text}".`);
    } else if (number.text === '000000') {
      fail(number, 'the registration number cannot be all zeros.');
    }

    result.valid = result.errors.length === 0;

    if (!result.valid && fixed !== compact && parseCIN(fixed, [], currentYear).valid) {
      result.suggestion = fixed;
    }

    // Unusual but not impossible: warn, do not reject.
    if (result.valid && result.listed && ['PTC', 'OPC', 'FTC'].includes(result.typeCode)) {
      result.warnings.push('Marked listed, but a private company cannot list its shares. Verify this one on MCA.');
    }
    return result;
  }

  function check(raw, currentYear = new Date().getFullYear()) {
    const { value, notes } = clean(raw);
    const compact = value.replace(/\s+/g, '');
    const invalid = (message, extra) => ({
      input: raw, kind: null, value, valid: false, errors: [message],
      warnings: [], notes, suggestion: null, ...extra
    });

    if (!compact) return invalid('There is no number on this line.');

    const many = value.split(/[,;|\t]|\s{2,}/).filter((x) => x.trim().length >= 7);
    if (many.length > 1) return invalid('More than one number on this line. Put each on its own line.');

    let result;
    if (/^[A-Z]{3}-\d{4}$/.test(compact)) {
      result = parseLLPIN(value, notes);
    } else if (/^[A-Z]{3}\d{4}$/.test(compact)) {
      result = invalid('An LLPIN needs a hyphen after the three letters.', {
        kind: 'LLP', suggestion: `${compact.slice(0, 3)}-${compact.slice(3)}`
      });
    } else if (/^[A-Z]{1,5}-\d*$/.test(compact) || /^[A-Z]{3}-[A-Z0-9]{1,8}$/.test(compact)) {
      result = invalid('An LLPIN is 3 letters, a hyphen, then 4 digits (for example AAA-1234).', { kind: 'LLP' });
      const [a, b] = compact.split('-');
      const guess = `${a.replace(/[01]/g, (c) => TO_LETTER[c])}-${b.replace(/[OI]/g, (c) => TO_DIGIT[c])}`;
      if (guess !== compact && /^[A-Z]{3}-\d{4}$/.test(guess)) result.suggestion = guess;
    } else if (/^F\d{5}$/.test(compact)) {
      result = invalid('This looks like an FCRN (a foreign company’s number), which is not a CIN or LLPIN.');
    } else if (compact.length < 12) {
      result = invalid('Not recognised. A CIN has 21 characters; an LLPIN looks like AAA-1234.');
    } else {
      result = parseCIN(value, notes, currentYear);
    }
    result.input = raw;
    return result;
  }

  /* One result per non-blank line; repeats are flagged with the first line number. */
  function checkAll(text, currentYear) {
    const seen = new Map();
    const results = [];
    String(text).split(/\r\n|\r|\n/).forEach((line, i) => {
      if (!line.replace(/[\s\u200B\uFEFF]/g, '')) return;
      const r = check(line, currentYear);
      r.line = i + 1;
      if (seen.has(r.value)) r.duplicateOf = seen.get(r.value);
      else seen.set(r.value, r.line);
      results.push(r);
    });
    return results;
  }

  const api = { check, checkAll, PARTS, STATES, TYPES };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CIN = api;
})(this);
