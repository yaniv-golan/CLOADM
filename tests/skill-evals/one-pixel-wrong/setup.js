// Builds box.bin (a DragonDOS binary) from src/box.asm with CLOADM's own assembler, into the directory given.
// A PMODE 4 box outline with one pixel of its right edge missing. Run: node setup.js <media dir>
'use strict';
const fs = require('fs'), path = require('path');
const Emu = require('../../load')();
const dir = process.argv[2] || '.';
const src = fs.readFileSync(path.join(__dirname, 'src', 'box.asm'), 'utf8');
fs.writeFileSync(path.join(dir, 'box.bin'), Emu.toBinary(Emu.assemble(src, '6809'), { format: 'dragondos' }));
