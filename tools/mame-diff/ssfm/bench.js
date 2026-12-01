// Whole-machine speed on the same diagnostic used in the register and pixel comparison.
const { performance } = require('node:perf_hooks');
const os = require('node:os');
const { trace } = require('./spec');
const { PHASE } = require('./gen-diag');

function measure(spec) {
  const machine = spec.machine();
  let frames = 0;
  const start = performance.now();
  while (machine.read(PHASE) !== 255 && frames < 1000) {
    machine.runFrame();
    machine.render();
    frames++;
  }
  const ms = performance.now() - start;
  if (machine.read(PHASE) !== 255) throw new Error('Benchmark firmware timed out');
  const seconds = frames / machine.fps;
  return { frames, seconds, msPerSecond: ms / seconds };
}
console.log(process.version, process.platform, process.arch, os.cpus()[0].model);
for (const id of ['dragon64', 'coco2b']) {
  const spec = trace(id, { directory: process.cwd() });
  measure(spec);
  const runs = Array.from({length: 5}, () => measure(spec));
  const samples = runs.map(r => r.msPerSecond).sort((a,b) => a-b);
  console.log(id, runs[0].frames, 'frames,', runs[0].seconds.toFixed(3), 'emulated seconds,',
    'median', samples[2].toFixed(1), 'ms/emu second, range',
    samples[0].toFixed(1), 'to', samples[4].toFixed(1), '('+(1000/samples[2]).toFixed(2)+'x real time)');
}
