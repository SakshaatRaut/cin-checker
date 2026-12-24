/* UI only. All parsing rules live in cin.js. */
(function () {
  'use strict';

  const PAGE = 100;      // cards drawn at a time, so huge pastes stay fast
  const SHOW_CHARS = 60; // longest unrecognised input echoed back

  const $ = (id) => document.getElementById(id);
  const input = $('input');
  const list = $('list');
  const filterButtons = [...document.querySelectorAll('[data-filter]')];

  let results = [];
  let filter = 'all';
  let shown = PAGE;

  // textContent only: pasted text is never interpreted as HTML.
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* The signature element: a CIN cut into its six labelled parts. */
  function anatomy(value, badChars = []) {
    const wrap = el('div', 'anatomy');
    CIN.PARTS.forEach((p) => {
      const part = el('span', `part part-${p.key}`);
      if (badChars.some((i) => i >= p.start && i < p.end)) part.classList.add('bad');
      part.style.flexGrow = p.end - p.start;
      part.append(el('code', '', value.slice(p.start, p.end)), el('small', '', p.label));
      wrap.append(part);
    });
    return wrap;
  }

  function facts(r) {
    const unknown = 'Not readable';
    if (r.kind === 'LLP') {
      return [
        ['Entity', 'LLP'],
        ['Listing', 'LLPs are not listed'],
        ['State', 'Not in an LLPIN'],
        ['Incorporated', 'Not in an LLPIN'],
        ['Type', 'Limited liability partnership']
      ];
    }
    return [
      ['Entity', 'Company'],
      ['Listing', r.listed === undefined ? unknown : r.listed ? 'Listed' : 'Unlisted'],
      ['State', r.state ? r.state + (r.registrar ? ` (${r.registrar})` : '') : unknown],
      ['Incorporated', r.year || unknown],
      ['Type', r.type || unknown]
    ];
  }

  function card(r) {
    const li = el('li', `card ${r.valid ? 'is-valid' : 'is-invalid'}`);

    const head = el('div', 'card-head');
    const long = r.value.length > SHOW_CHARS;
    head.append(
      el('span', 'line', `Line ${r.line}`),
      el('code', 'number', long ? `${r.value.slice(0, SHOW_CHARS)}…` : r.value || '(blank)'),
      el('span', 'verdict', r.valid ? '✓ Valid format' : '✕ Not valid')
    );
    li.append(head);

    if (r.errors.length) {
      const ul = el('ul', 'errors');
      r.errors.forEach((e) => ul.append(el('li', '', e)));
      li.append(ul);
    }

    if (r.suggestion) {
      const p = el('p', 'suggestion', 'Possible fix (check it against your source document):');
      const use = el('button', 'link', r.suggestion);
      use.type = 'button';
      use.addEventListener('click', () => replaceLine(r.line, r.suggestion));
      p.append(use);
      li.append(p);
    }

    if (r.kind === 'Company' && r.value.length === 21) li.append(anatomy(r.value, r.badChars));

    // For a broken number, show only what could genuinely be read.
    if (r.valid || (r.kind === 'Company' && r.value.length === 21)) {
      const dl = el('dl', 'facts');
      facts(r).forEach(([term, detail]) => {
        const box = el('div');
        box.append(el('dt', '', term), el('dd', '', String(detail)));
        dl.append(box);
      });
      li.append(dl);
    }

    const extra = [...r.warnings];
    if (r.duplicateOf) extra.push(`Same number as line ${r.duplicateOf}.`);
    extra.forEach((w) => li.append(el('p', 'warning', w)));
    if (r.notes.length) li.append(el('p', 'note muted small', r.notes.join(' ')));
    return li;
  }

  const visible = () =>
    results.filter((r) => filter === 'all' || r.valid === (filter === 'valid'));

  function render() {
    const rows = visible();
    list.replaceChildren(...rows.slice(0, shown).map(card));

    const valid = results.filter((r) => r.valid).length;
    const counts = { all: results.length, valid, invalid: results.length - valid };
    filterButtons.forEach((b) => {
      b.querySelector('b').textContent = counts[b.dataset.filter];
      b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
    });

    $('none').hidden = rows.length > 0;
    $('none').textContent = filter === 'invalid' ? 'No problems found.' : 'No valid numbers yet.';
    $('more').hidden = rows.length <= shown;
    $('more').textContent = `Show ${Math.min(PAGE, rows.length - shown)} more of ${rows.length - shown}`;
    $('status').textContent = `${counts.valid} valid, ${counts.invalid} with problems.`;
  }

  function update() {
    results = CIN.checkAll(input.value);
    shown = PAGE;
    const has = results.length > 0;
    $('empty').hidden = has;
    $('output').hidden = !has;
    $('clear').disabled = !input.value;
    $('line-count').textContent = has ? `${results.length} ${results.length === 1 ? 'number' : 'numbers'}` : '';
    render();
  }

  function replaceLine(line, value) {
    const lines = input.value.split(/\r\n|\r|\n/);
    lines[line - 1] = value;
    input.value = lines.join('\n');
    update();
  }

  function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheets running pasted text as a formula
    return `"${s.replace(/"/g, '""')}"`;
  }

  function download() {
    const header = ['Line', 'Number', 'Valid', 'Problems', 'Entity', 'Listing', 'State', 'Year', 'Type'];
    const rows = results.map((r) => {
      const f = r.kind === 'LLP' || r.kind === 'Company' ? facts(r).map((x) => x[1]) : ['', '', '', '', ''];
      return [r.line, r.value, r.valid ? 'Yes' : 'No', [...r.errors, ...r.warnings].join(' '), ...f];
    });
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'cin-check.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 200);
  });

  $('example').addEventListener('click', () => {
    input.value = [
      'L17110MH1973PLC019786',
      'AAA-1234',
      'u72900ka2015ptc082988',
      'U72900MH2O15PTC123456',
      'AAB1234',
      'L85110KA1981PLC01311'
    ].join('\n');
    filter = 'all';
    update();
  });
  $('clear').addEventListener('click', () => {
    input.value = '';
    filter = 'all';
    update();
    input.focus();
  });
  filterButtons.forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.filter;
    shown = PAGE;
    render();
  }));
  $('more').addEventListener('click', () => { shown += PAGE; render(); });
  $('download').addEventListener('click', download);

  const sample = anatomy('L17110MH1973PLC019786');
  const legend = el('ul', 'legend'); // phones hide the segment labels, so list them
  CIN.PARTS.forEach((p) => {
    const item = el('li', `part-${p.key}`);
    item.append(el('code', '', sample.querySelector(`.part-${p.key} code`).textContent), p.label);
    legend.append(item);
  });
  $('specimen').append(sample, legend);
  update(); // the browser may restore text after a reload
})();
