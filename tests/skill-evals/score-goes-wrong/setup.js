// Builds score.bin (a DragonDOS binary) from score.asm with CLOADM's own assembler, into the directory given.
// A game loop that shows SCORE nnn; a bug sometimes writes the tick count over the score. Run: node setup.js <media dir>
'use strict';
const fs = require('fs'), path = require('path');
const Emu = require('../../load')();
const dir = process.argv[2] || '.';
const src = fs.readFileSync(path.join(__dirname, 'files', 'score.asm'), 'utf8');
fs.writeFileSync(path.join(dir, 'score.bin'), Emu.toBinary(Emu.assemble(src, '6809'), { format: 'dragondos' }));
