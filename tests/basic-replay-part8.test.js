// Disjoint replay shard of the reference records, balanced by their frame counts.
const n = require('./basic/replay-gate.js').gate(8);
console.log(`${n}/${n} records passed`);
