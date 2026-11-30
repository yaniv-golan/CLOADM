/*
 * Recording a machine's sound and picture as it runs, for the command line (--wav, --record, --record-dir) and the
 * MCP server's record tool alike. Nothing here touches files: each surface writes the bytes where it writes.
 *
 *   soundStage(machine)            -> { next() }: the samples of the frame just run (Float32Array, -1..1), through the
 *                                     page's own output stage (js/host/audio.js AudioOutput) without its DC-blocking
 *                                     filter, at RECORD_RATE Hz and RECORD_SCALE (the 6-bit DAC's step is 320, so DAC
 *                                     value d is 320 x d, at most 20160; the single-bit output adds 10240); the frame's
 *                                     sample count comes from a sampleClock at the machine's exact frame rate, so the
 *                                     sound never drifts from the frames
 *   soundRecording(machine)        -> { frame(), finish() -> { bytes (a 16-bit mono WAV), samples, seconds } }
 *   clipRecording(machine, opts)   -> { frame(), finish() -> { bytes (an AVI 1.0), frames, width, height, samples } }
 *                                     opts.maxBytes: the AVI's limit (default AVI_LIMIT, 1 GiB)
 *   framesRecording(machine, onFrame) -> { frame(), finish() -> { bytes (the sound, a WAV), frames, width, height,
 *                                     samples } }: each frame handed to onFrame(frame, index) as it runs (the command
 *                                     line's --record-dir writes it as a PNG), its sound kept
 * A picture recording (clip, frames) also gives frames, width and height so far, and rate (the machine's frame rate).
 * machine: the machine, or a function giving the machine in use (the command line's can change machine mid-run).
 * frame() is called after each frame the machine runs. A clip refuses a frame of another size (a mode or monitor
 * change: 'record-size-changed') or past its limit ('record-too-big'), as a RecordingError with the frame's details.
 */
import { AudioOutput } from '../host/audio.js';
import { AVI_LIMIT, aviWriter, frameRate, sampleClock } from './avi.js';
import { pcm16, writeWav } from './cassette.js';

export const RECORD_RATE = 44100;
export const RECORD_SCALE = 20160;

export class RecordingError extends Error {
  constructor(code, message, details = {}) { super(message); this.code = code; Object.assign(this, details); }
}

const machineOf = (machine) => (typeof machine === 'function' ? machine : () => machine);

export function soundStage(machine) {
  const m = machineOf(machine);
  let pending = null;
  const out = new AudioOutput(RECORD_RATE, { buffered: () => 0, write: (c) => { pending = c; } }, { highPass: false });
  out.volume = RECORD_SCALE / 32767;
  const clock = sampleClock(RECORD_RATE, frameRate(m().tickHz, m().frameCycles));
  return {
    next() {
      const mm = m();
      out.render(mm.audioEvents, mm.frameCycles, clock.next(), null);
      const c = pending || new Float32Array(0);
      pending = null;
      return c;
    },
  };
}

const joined = (chunks) => {
  const n = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return all;
};

export function soundRecording(machine) {
  const stage = soundStage(machine), chunks = [];
  return {
    frame() { chunks.push(stage.next()); },
    finish() { const samples = joined(chunks); return { bytes: writeWav(samples, RECORD_RATE), samples: samples.length, seconds: samples.length / RECORD_RATE }; },
  };
}

// a frame of the size the recording's frames have (the first sets it) -> nothing; another size is record-size-changed
const sameSize = (frames, size, f) => {
  if (!frames) { size.width = f.width; size.height = f.height; return; }
  if (f.width !== size.width || f.height !== size.height) {
    throw new RecordingError('record-size-changed', `frame ${frames} is ${f.width}x${f.height}, the frames before it ${size.width}x${size.height} (a mode or monitor change)`, { frame: frames, width: f.width, height: f.height, was: { width: size.width, height: size.height } });
  }
};

export function framesRecording(machine, onFrame) {
  const m = machineOf(machine), rate = frameRate(m().tickHz, m().frameCycles), stage = soundStage(machine), chunks = [], size = { width: 0, height: 0 };
  let frames = 0;
  return {
    rate,
    get frames() { return frames; },
    get width() { return size.width; },
    get height() { return size.height; },
    frame() {
      const samples = stage.next(), f = m().render();
      sameSize(frames, size, f);
      onFrame(f, frames);
      chunks.push(samples);
      frames++;
    },
    finish() { const samples = joined(chunks); return { bytes: writeWav(samples, RECORD_RATE), frames, width: size.width, height: size.height, samples: samples.length }; },
  };
}

export function clipRecording(machine, { maxBytes = AVI_LIMIT } = {}) {
  const m = machineOf(machine), rate = frameRate(m().tickHz, m().frameCycles), stage = soundStage(machine);
  const avi = aviWriter({ rate, sampleRate: RECORD_RATE, maxBytes }), size = { width: 0, height: 0 };
  let frames = 0;
  return {
    rate,
    get frames() { return frames; },
    get width() { return size.width; },
    get height() { return size.height; },
    frame() {
      const samples = stage.next(), f = m().render();
      sameSize(frames, size, f);
      try { avi.addFrame(f, pcm16(samples)); } catch (e) {
        if (e.code !== 'too-big') throw e;
        throw new RecordingError('record-too-big', `frame ${frames} would take it past ${maxBytes} bytes`, { frame: frames, maxBytes });
      }
      frames++;
    },
    finish() {
      if (!frames) throw new RecordingError('record-empty', 'no frames ran while it recorded');
      const bytes = avi.finish();
      return { bytes, frames, width: size.width, height: size.height, samples: avi.samples };
    },
  };
}
