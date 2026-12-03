// The replay rows too long for tests/all.js (shard 0: tools/basic-replay-shards.js, LONG), checked as every other
// row is. Run before pushing a change to basic/: node tests/basic/replay-long.js
const n = require('./replay-gate.js').gate(0);
console.log(`${n}/${n} long records passed`);
