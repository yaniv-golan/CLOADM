// Builds stack.bin (a DragonDOS binary) from stack.asm with CLOADM's own assembler, into the directory given.
// A program that leaks two bytes of stack every 16 fields and crashes when the stack reaches its code. Run: node setup.js <media dir>
'use strict';
const fs = require('fs'), path = require('path');
const Emu = require('../../load')();
const dir = process.argv[2] || '.';
const src = fs.readFileSync(path.join(__dirname, 'files', 'stack.asm'), 'utf8');
fs.writeFileSync(path.join(dir, 'stack.bin'), Emu.toBinary(Emu.assemble(src, '6809'), { format: 'dragondos' }));
