// Run with: node test.js
const assert = require('node:assert/strict');
const { check, checkAll } = require('./cin.js');

const c = (s) => check(s, 2026);
let passed = 0;
function test(name, fn) { fn(); passed++; }

test('the brief’s CIN', () => {
  const r = c('L17110MH1973PLC019786');
  assert.ok(r.valid);
  assert.deepEqual([r.kind, r.listed, r.state, r.year, r.typeCode],
    ['Company', true, 'Maharashtra', 1973, 'PLC']);
});
test('LLPIN', () => assert.ok(c('AAA-1234').valid));
test('lower case, spaces, zero-width and en dash are tidied', () => {
  assert.ok(c('  l17110 mh1973plc019786 ').valid);
  assert.ok(c('\u200BL17110MH1973PLC019786,').valid);
  assert.ok(c('aaa\u20131234').valid);
});
test('letter O typed for zero is caught and corrected', () => {
  const r = c('U72900MH2O15PTC123456');
  assert.equal(r.valid, false);
  assert.equal(r.suggestion, 'U72900MH2015PTC123456');
  assert.match(r.errors[0], /Characters 9–12/);
});
test('wrong length', () => {
  assert.match(c('L17110MH1973PLC01978').errors[0], /20, 1 too few/);
  assert.match(c('L17110MH1973PLC0197860').errors[0], /22, 1 too many/);
});
test('each bad part is reported', () => {
  const r = c('X1711AZZ2090ABC000000');
  assert.equal(r.errors.length, 6);
});
test('future year', () => assert.match(c('U72900MH2027PTC123456').errors[0], /future/));
test('newer Registrar codes', () => {
  assert.equal(c('U62011UW2026PTC200001').state, 'Uttar Pradesh');
  assert.equal(c('U62011ME2026PTC200001').registrar, 'RoC Nagpur');
});
test('listed private company warns but stays valid', () => {
  const r = c('L72900MH2015PTC123456');
  assert.ok(r.valid);
  assert.equal(r.warnings.length, 1);
});
test('LLPIN mistakes', () => {
  assert.equal(c('AAB1234').suggestion, 'AAB-1234');
  assert.equal(c('AAB-12O4').suggestion, 'AAB-1204');
  assert.equal(c('AAB-123').valid, false);
  assert.equal(c('AAB-0000').valid, false);
});
test('other junk', () => {
  for (const s of ['hello', 'F01234', '😀😀😀', '<img src=x onerror=alert(1)>', 'A'.repeat(100000)]) {
    assert.equal(c(s).valid, false, s.slice(0, 20));
  }
  assert.match(c('AAA-1234, AAB-1234').errors[0], /More than one/);
});
test('blank lines are skipped, duplicates flagged, line numbers kept', () => {
  const r = checkAll('AAA-1234\n\n  \r\naaa-1234\n', 2026);
  assert.equal(r.length, 2);
  assert.deepEqual([r[1].line, r[1].duplicateOf], [4, 1]);
});

console.log(`${passed} tests passed`);
