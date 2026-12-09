// Each source edit preserves instruction lengths so an unrelated layout failure cannot satisfy the test.
const assert = require('node:assert/strict');
const { buildBasic } = require('../tools/build-basic.js');

// An identity edit takes the same strict route and is accepted.
assert.doesNotThrow(() => buildBasic({ checks: 'production', edit: (file, source) => source }));

function refuse(file, transform, message) {
  assert.throws(() => buildBasic({ checks: 'production', edit(name, source) {
    if (name !== file) return source;
    const edited = transform(source);
    assert.notEqual(edited, source, `missing fixture in ${file}`);
    return edited;
  } }), { message });
}

// The game pins export the displaced address. Placement rejects the ±1 edits to CLSDEF and KBPOLL.
for (const [pin, file, address, placed] of [
  ['GAMEIRQ', 'gfx.inc', 0x9D3D, false], ['GAMEFIR', 'fp.inc', 0xB469, false],
  ['DIGBEEP', 'sound.inc', 0xBD41, false], ['DIGJOY', 'sound.inc', 0xBD52, false],
  ['CLSDEF', 'clsfill.inc', 0xBA77, true], ['KBPOLL', 'kbpoll.inc', 0xBBE5, true],
]) {
  for (const offset of [-1, 1]) {
    const hex = n => '$' + n.toString(16).toUpperCase();
    const message = placed
      ? `basic: no routine starts within 8 bytes below ${hex(address)} for ${pin} (${file}): move a routine so one does`
      : `basic: ${pin} must be at ${hex(address)} (PINS), found ${hex(address + offset)}`;
    refuse(file, source => source.replace(new RegExp(`^${pin}\\b`, 'm'),
      `${pin} EQU *${offset < 0 ? '-1' : '+1'}\nPINBODY`), message);
  }
}

// Bind each return label to a caller with a different tag. Swapping the continuous and gapped labels
// checks both names in one fixture. The single-label case also exercises the gapped caller's check.
for (const [label, wrong] of [['CLBASR', 'CMTAG0R'], ['CMTAG1R', 'CMTAG0R']]) {
  refuse('cassette.inc', source => source.replace(new RegExp(`^${label}\\b`, 'm'),
    `${label} EQU ${wrong}\nTAGBODY`), `basic: ${label} has the wrong cassette return-address tag`);
}
refuse('cassette.inc', source => source.replace(/^CMTAG([01])R\b/gm,
  (_, bit) => bit === '0' ? 'CMTAG1R' : 'CMTAG0R'), 'basic: CMTAG0R has the wrong cassette return-address tag');

// Bytes 5 and 6 of DRVEC are the two data bytes between DEVD1 and CFILL. Make byte 5 negative.
refuse('cassette.inc', source => source.replace(/^(\s*FCB\s+)1,0$/m, '$1$FF,0'),
  'basic: DRVEC byte 5 no longer encodes the expected DRAW direction');
// A branch operand supplies the first table byte. Move the table label by one byte without
// changing any instruction or assembly placement; each release check must diagnose its own table.
for (const label of ['DRLET', 'GPACT']) {
  const alias = new RegExp(`^(${label}\\s+EQU\\s+\\*)-1\\b`, 'm');
  assert.throws(() => buildBasic({ checks: 'production', edit: (name, source) => source.replace(alias, '$1') }),
    { message: `basic: ${label} has the wrong shared branch displacement` });
}
console.log('basic production checks: six pins at ±1, three cassette return tags, one DRAW sign and both shared branch bytes refused');
console.log('all production layout checks passed');
