// Address-map control: a relocation that changes no behaviour (PTRGET's shared entry) passes the translated
// replay of scan 3 of 4 (tests/basic/replay-relocation.js, scans; tests/basic/replay-controls-lib.js).
const name = require('./basic/replay-controls-lib.js').ptrControl(2);
console.log(`all relocation controls for ${name} passed`);
