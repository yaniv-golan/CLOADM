// Run: node tests/basic-cassette-sync.test.js
//
// The cassette's sync byte counts only after a leader (basic/cassette.inc CRBLK, docs/clean-room-basic.md section 13)
// [OWN]: a tape whose first file is written with no leader at all ($3C straight away), then a file with its leader,
// loads the second (CLOAD shows F TWO, then OK); a mutant that takes a sync with no leader before it reads the first
// and fails (?IO ERROR). The tape is built here from our own bytes (two one-line ASCII programs), nothing from a ROM.
const { Emu, buildBasic, check, tally } = require('./basic/basic-cassette-lib.js');
const Basic = require('./basic/basic-cassette-lib.js').Basic;

const blocksOf = (name, text) => [...Emu.casBlocks(Emu.buildCas([{ name, type: 'basic', ascii: true, data: Buffer.from(text) }], { family: 'dragon' }))];
const laid = (blocks, leader) => blocks.flatMap((k) => {
  let sum = k.type + k.data.length;
  for (const x of k.data) sum += x;
  return [...new Array(leader).fill(0x55), 0x3C, k.type, k.data.length, ...k.data, sum & 0xFF, 0x55];
});
const tape = Uint8Array.from([...laid(blocksOf('ONE', '10 PRINT 1\r'), 0), ...laid(blocksOf('TWO', '10 PRINT 2\r'), 128)]);

function cload(rom) {
  const b = new Basic(rom);
  if (!b.waitOk({ limit: 600, stable: 3 })) return null;
  b.m.deck.insert(new Emu.Tape(tape, b.m.tickHz, 'test', b.m.profile.tape));
  b.type('CLOAD\n');
  return b.waitOk({ limit: 3000 }) ? b.screen().slice(0, 2).join('|') : null;
}
const want = 'F TWO|OK';
const got = cload(buildBasic().rom);
check('a file with no leader is passed over: CLOAD loads the next, F TWO', got === want, JSON.stringify(got));

// the mutant: the test that a sync byte comes after a leader turned off; if its source is not found the check fails
const from = '        CMPB    <CCNT           ; no alternating window since entering CRBLK\n        BEQ     CRS1';
let found = false;
const mutant = buildBasic({ edit: (f, s) => {
  if (f !== 'cassette.inc' || !s.includes(from)) return s;
  found = true;
  return s.replace(from, from.replace('BEQ     CRS1', 'BRN     CRS1'));
} }).rom;
check('the mutant\'s source is found (the sync test after the leader)', found);
const mutGot = found ? cload(mutant) : want;
check('mutant "a sync with no leader taken": the first file read, no F TWO', mutGot !== want, JSON.stringify(mutGot));

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
