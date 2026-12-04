// Run: node tests/basic-sound.test.js
//
// The clean-room BASIC's sound (docs/clean-room-basic-p2.md sections 6 and 7; decisions 3 and 4): PLAY (every
// command). BASIC is typed into a Dragon 64 running the image assembled from basic/ at test time (no other ROM). The
// sound is measured from a write tap on the PIAs (the harness's #wav: every DAC write and every change to whether the
// DAC is heard, with its CPU cycle) and checked against what the document specifies, computed here from its formulas
// and the ROM's equates (the constants fitted to the black-box measures, section 7), not from the 6809 code: every
// note's period to the cycle (the note table rounded on its octave's grid) and within a step of that grid of equal
// temperament, lengths in fields (ceil(PLAYW / (L x T)), dots, at most 255) and TIMER counting through them, sub-field requests through the next field, the levels 31 - V and 31 + V and the default's, where the next sound starts from (the
// DAC left where the last one ended, sound off), =var; and X var$; (nested). SOUND, AUDIO and the errors are in
// tests/basic-sound-audio.test.js, JOYSTK in tests/basic-sound-joystk.test.js; the shared code is
// tests/basic/basic-sound-lib.js.
const { buildBasic } = require('../tools/build-basic.js');
const { Basic } = require('./basic/harness.js');
const { check, tally, EQ, FIELD, PLAYW, GRID, VMID, PVDEF, SNDH, SNDL, SNDU, SNDP0, SNDPK, IRQC, boot, typeAll, last, wav, cleanPeriods, st, period, etPeriod, NOTES } = require('./basic/basic-sound-lib.js');

// ---- the fitted equates against the real ROM's black-box measures (tests/basic/bb/bb2-real.jsonl, measures only) ----
{
  const real = new Map(require('fs').readFileSync(require('path').join(__dirname, 'basic/bb/bb2-real.jsonl'), 'utf8').split('\n')
    .filter(Boolean).map((l) => JSON.parse(l)).map((c) => [c.case, c]));
  const snd = (c, name) => real.get(c).sounds.find((s) => s.name === name).tones;
  // octave 1's C-G: the median is an interrupted period there (section 6), the period and the field interrupt
  const pitch = [['o1', 0], ['o2', 12], ['o3', 24], ['o4', 36], ['o5', 48]];
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  const want = [], got = [];
  for (const [name, base] of pitch) snd('snd-play-pitch', name).forEach((t, i) => { want.push(t.period); got.push(period(base + NAT[i]) + (base === 0 && NAT[i] <= 7 ? IRQC : 0)); });
  snd('snd-play-pitch', 'accidentals').forEach((t, i) => { want.push(t.period); got.push(period(12 + i)); });
  [25, 26, 27, 28, 30, 31, 32, 33, 34, 35].forEach((s, i) => { want.push(snd('snd-play-pitch', 'flats')[i].period); got.push(period(s)); });
  check(`NOTEA and the grids give the ${want.length} measured periods to the cycle`, want.join() === got.join(), got.filter((p, i) => p !== want[i]).join(' '));
  const sp = [1, 50, 100, 150, 255].map((t) => [snd('snd-sound', `t${t}`)[0].period, SNDP0 + SNDPK * (256 - t)]);
  check('SNDP0 and SNDPK give SOUND\'s measured periods', sp.every(([a, b]) => a === b), JSON.stringify(sp));
  const sl = [1, 2, 5, 10, 20].map((d) => snd('snd-sound', `d${d}`)[0].length / FIELD - d * SNDU);
  check('SNDU: each measured SOUND length between d x SNDU - 1 and d x SNDU fields', sl.every((x) => x > -1 && x <= 0), sl.map((x) => x.toFixed(2)).join(' '));
  const pl = [1, 2, 4, 8, 16, 32].map((L) => snd('snd-play-length', `l${L}`)[0].length / FIELD - Math.ceil(PLAYW / (2 * L)));
  check('PLAYW: each measured L1-L32 length at T2 between n - 1 and n fields', pl.every((x) => x > -1 && x <= 0.1), pl.map((x) => x.toFixed(2)).join(' '));
  const v = snd('snd-play-volume', 'v20')[0], d = snd('snd-play-length', 'l4')[0];
  check('VMID and PVDEF give the measured levels (V20, the default)', v.low === VMID - 20 && v.high === VMID + 20 && d.low === ((EQ('VMID') + 2 - PVDEF) & 0xFC) >> 2 && d.high === ((EQ('VMID') + 2 + PVDEF) & 0xFC) >> 2);
  const s1 = snd('snd-sound', 't1')[0];
  check('SNDL and SNDH give SOUND\'s measured levels', s1.low === SNDL && s1.high === SNDH);
}

// ---- pitch: every note of every octave, by letter with # and by number ----
{
  const b = boot();
  for (let o = 1; o <= 5; o++) {
    const m = wav(b, `PLAY "T4O${o}${NOTES.join('')}"`);
    const per = cleanPeriods(m), want = NOTES.map((_, k) => period((o - 1) * 12 + k));
    const off = per.map((p, k) => Math.abs(p / etPeriod((o - 1) * 12 + k) - 1));
    check(`O${o}: 12 tones, each period exact (${want.join(' ')})`, per.length === 12 && per.every((p, k) => p === want[k]), per.join(' '));
    check(`O${o}: every period within one step of its grid (${GRID(o)[0]} cycles) of equal temperament`, off.length === 12 && off.every((d, k) => d * etPeriod((o - 1) * 12 + k) <= GRID(o)[0]), `worst ${(Math.max(...off) * 100).toFixed(3)}%`);
    if (o === 1) {
      // C to G (periods over half a field): the median holds the field interrupt, which takes IRQC cycles as the
      // original's. G's period is only 51% of a field, so about half its periods hold the interrupt and its median is
      // the interrupted one or, with exactly half, the mean of the two (the field's phase decides; the real's was 9235)
      const med = want.map((p, k) => p + (k <= 7 ? IRQC : 0)), got = m.tones.map((t) => t.period);
      const okG = got[7] === med[7] || got[7] === want[7] + IRQC / 2;
      check(`O1: the tones' median periods, C to F# holding the field interrupt's ${IRQC} cycles, G it or half of it (${med.join(' ')})`, got.length === 12 && got.every((p, k) => k === 7 ? okG : p === med[k]), got.join(' '));
    }
    if (o <= 2) continue;
    check(`O${o}: the tones' median periods are the periods (none holds a field interrupt in most periods)`, m.tones.map((t) => t.period).join() === want.join());
  }
  let m = wav(b, 'PLAY "T4O3D-DE-EG-GA-AB-BC+"');
  check('flats and +: D- D E- E G- G A- A B- B C+ in O3', cleanPeriods(m).join() === [25, 26, 27, 28, 30, 31, 32, 33, 34, 35, 25].map(period).join(), cleanPeriods(m).join(' '));
  m = wav(b, 'PLAY "T8O2N1N2N3N4N5N6N7N8N9N10N11N12"');
  check('N1-N12 are C to B', cleanPeriods(m).join() === NOTES.map((_, k) => period(12 + k)).join());
  m = wav(b, 'PLAY "T8O2;1;3;5;12;10"');
  check('a number alone is a note: 1 3 5 12 10', cleanPeriods(m).join() === [12, 14, 16, 23, 21].map(period).join(), cleanPeriods(m).join(' '));
  m = wav(b, 'PLAY "T8O2A O+A O-A"');
  check('O+ and O- move the octave by one', cleanPeriods(m).join() === [21, 33, 21].map(period).join());
  for (const s of ['O3>A', 'O3<A', 'O1C-', 'O5B+', 'O2C-', 'O3B+', 'O3B#']) {
    m = wav(b, `PLAY "${s}"`);
    check(`PLAY "${s}": ?FC ERROR without a pitched note [BB bb16]`,
      last(b) === '?FC ERROR' && m.tones.every(t => t.period === null), last(b));
  }
  const c = boot();
  m = wav(c, 'PLAY "A"');
  check('the first PLAY: octave 3, its A', m.tones.length === 1 && cleanPeriods(m)[0] === period(33), `${cleanPeriods(m)}`);
}

// ---- lengths in fields: L, T, dots, pauses ----
// A note of 1/L at tempo T with d dots lasts c = PLAYW / (L x T) fields rounded up, with two dots adding two halves of the base, and other counts adding half the last
// part, at most 255; it stops at the end of the period in which the c-th field since its start begins, so it lasts
// from c - 1 fields to c fields and a period
{
  const b = boot();
  const fields = (L, T, d = 0) => {
    if (d === 2) { const base = Math.ceil(PLAYW / (L * T)); return Math.min(255, base + 2 * (base >> 1)); }
    let q = Math.ceil(PLAYW / (L * T)), c = q; for (let i = 0; i < d; i++) { q >>= 1; c += q; } return Math.min(c, 255); };
  const near = (t, c) => t && t.length > (c - 1) * FIELD - 2 * t.period && t.length < c * FIELD + 2 * t.period;
  const cases = [['A', 4, 2, 0], ['L1A', 1, 2, 0], ['L2A', 2, 2, 0], ['L8A', 8, 2, 0], ['L64A', 64, 2, 0], ['T1L4A', 4, 1, 0], ['T5L4A', 4, 5, 0],
    ['T2L4.A', 4, 2, 1], ['T2L4..A', 4, 2, 2], ['L13T3A', 13, 3, 0], ['T1L1A', 1, 1, 0], ['T1L1.A', 1, 1, 1],
    ['T8L4' + '.'.repeat(9) + 'A', 4, 8, 9], ['T8L4' + '.'.repeat(129) + 'A', 4, 8, 129]];
  for (const [s, L, T, d] of cases) {
    const m = wav(b, `PLAY "${s}"`), t = m.tones[0], c = fields(L, T, d);
    check(`PLAY "${s}": one tone of ${c} fields`, m.tones.length === 1 && near(t, c), t ? `${(t.length / FIELD).toFixed(2)} fields (period ${t.period})` : 'no tone');
  }
  // the count kept (PLDOT, until the next L) stops at 8 dots: lengths alone cannot pin it, as the 7th and 8th dots add
  // at most a field, within a length's tolerance
  const dotsKept = (rom, d) => { const x = rom ? new Basic(rom) : b; if (rom && !x.waitOk({ limit: 600, stable: 3 })) throw new Error('no OK at boot');
    typeAll(x, [`PLAY "T255L4${'.'.repeat(d)}A":PRINT PEEK(${EQ('PLDOT')})`]); return last(x).trim(); };
  const kept = [7, 8, 9, 129].map((d) => dotsKept(null, d));
  check('PLAY keeps 7, 8, 8 and 8 dots for 7, 8, 9 and 129', kept.join() === '7,8,8,8', kept.join());
  const cap7 = buildBasic({ edit: (f, text) => { if (f !== 'play.inc') return text; if (!/CMPB +#8 /.test(text)) throw new Error('dot mutant: no CMPB #8'); return text.replace(/CMPB +#8 /, 'CMPB    #7 '); } }).rom;
  const kept7 = dotsKept(cap7, 9);
  check('mutant "dots capped at 7" fails the kept-count check', kept7 !== '8', kept7 + ' kept for 9 dots');
  // mutant: dots counted without the cap of 8, so 129 dots read as a negative count and add nothing
  // (INCB and three NOPs keep the size of CMPB #8 / ADCB #0)
  const cap = /CMPB +#8( +;.*)\n( +)ADCB +#0/;
  let used = false;
  const mrom = buildBasic({ edit: (f, text) => { if (f !== 'play.inc') return text; if (!cap.test(text)) throw new Error('dot mutant: no dot cap in play.inc'); used = true; return text.replace(cap, 'INCB\n$2NOP\n$2NOP\n$2NOP'); } }).rom;
  const mb = new Basic(mrom);
  if (!mb.waitOk({ limit: 600, stable: 3 })) throw new Error('dot mutant: no OK at boot');
  const mm = wav(mb, `PLAY "T8L4${'.'.repeat(129)}A"`), mt = mm.tones[0];
  check('mutant "dots uncapped" fails the 129-dot check', used && !(mm.tones.length === 1 && near(mt, fields(4, 8, 129))), mt ? `${(mt.length / FIELD).toFixed(2)} fields` : 'no tone');
  // A sub-field request waits for the next field boundary. At the same pitch, different
  // starting phases give different numbers of complete four-write periods.
  const shortCounts = [];
  let m;
  for (const prefix of ['', 'X=1:', 'X=1+2:', 'X=SQR(3):']) {
    m = wav(b, prefix + 'PLAY "T255L4A"');
    const writes = m.events.filter((e) => e.dac && e.on);
    const wave = [VMID, 46, VMID, 17];
    shortCounts.push(writes.length);
    check('sub-field PLAY ' + prefix + 'one field at the default A pitch',
      m.tones.length === 1 && near(m.tones[0], 1) && writes.length >= 4 && writes.length % 4 === 0 &&
      writes.every((e, i) => e.v === wave[i % 4]) && (writes.length === 4 || m.tones[0].period === period(33)),
      writes.length + ' writes');
  }
  check('the field phase changes the length of a sub-field note', new Set(shortCounts).size > 1, shortCounts.join(', '));
  // a dot after a note or a pause: ?FC ERROR, after the note has played
  for (const [s, k] of [['L4A.', 1], ['L4.A.', 1], ['AP8.C', 1]]) {
    m = wav(b, `PLAY "${s}"`);
    check(`PLAY "${s}": ${k} tone, then ?FC ERROR`, m.tones.length === k && last(b) === '?FC ERROR', `${m.tones.length} ${last(b)}`);
  }
  // a pause is heard as nothing but keeps the sound on: it and the note after it are one tone
  typeAll(b, ['PLAY "T4L4"']);
  for (const [s, L] of [['AP4C', 4], ['AP8C', 8], ['AP2C', 2]]) {
    m = wav(b, `PLAY "${s}"`);
    const t = m.tones[1], c = fields(4, 4) + fields(L, 4);
    check(`PLAY "${s}" at T4: the pause and C one tone of ${c} fields, at C's period`, m.tones.length === 2 && near(t, c) && t.period === period(24) && t.low === m.tones[0].low,
      t ? `${(t.length / FIELD).toFixed(2)} fields, period ${t.period}` : `${m.tones.length} tones`);
  }
  // TIMER counts through notes and SOUND
  typeAll(b, ['TIMER=0:PLAY "T2L4CDEF":PRINT TIMER']);
  check('TIMER through PLAY "L4CDEF" at T2: 4 x 32 fields', Math.abs(Number(last(b)) - 4 * fields(4, 2)) <= 1, last(b));
  typeAll(b, ['TIMER=0:SOUND 100,20:PRINT TIMER']);
  check(`TIMER through SOUND 100,20: ${20 * SNDU} fields`, Math.abs(Number(last(b)) - 20 * SNDU) <= 1, last(b));
  // notes straight after each other: L4, L8, L16 in one string
  m = wav(b, 'PLAY "T2L4AL8CL16E"');
  const t3 = m.tones, gap = (j) => t3[j].start - t3[j - 1].start;
  check('lengths change within a string: L4, L8, then L16', t3.length === 3 && Math.abs(gap(1) - 31.5 * FIELD) < FIELD && Math.abs(gap(2) - 15.5 * FIELD) < FIELD && near(t3[2], 8),
    t3.map((t) => `${t.start}+${t.length}`).join(' '));
}

// ---- volume, and where the next sound starts from ----
{
  const b = boot();
  const lev = (v) => [((EQ('VMID') + 2 - v) & 0xFC) >> 2, ((EQ('VMID') + 2 + v) & 0xFC) >> 2];
  let m = wav(b, 'PLAY "T16A"');
  check('the first PLAY after a cold start starts from level 0 (the DAC as reset left it)', m.tones[0].low === 0 && m.tones[0].high === lev(PVDEF)[1], `${m.tones[0].low}-${m.tones[0].high}`);
  check(`after PLAY: sound off, the multiplexer on the DAC, the DAC at the volume's high level ${lev(PVDEF)[1]}`, !st(b).on && st(b).mux === 0 && st(b).dac === lev(PVDEF)[1], JSON.stringify(st(b)));
  m = wav(b, 'PLAY "T16A"');
  check(`the default volume: levels ${lev(PVDEF).join('-')} (17-46)`, m.tones[0].low === 17 && m.tones[0].high === 46 && lev(PVDEF).join() === '17,46', `${m.tones[0].low}-${m.tones[0].high}`);
  for (const v of [5, 15, 20, 31]) {
    const from = st(b).dac;
    m = wav(b, `PLAY "V${v}T16A"`);
    const t = m.tones[0];
    check(`V${v}: levels ${VMID - v} and ${VMID + v} (from ${from})`, m.tones.length === 1 && t.low === Math.min(VMID - v, from) && t.high === Math.max(VMID + v, from), `${t.low}-${t.high}`);
  }
  m = wav(b, 'PLAY "V0T16A"');
  check('V0 after V31: no wave, only the level the DAC was left at (62) and the middle', m.tones.length === 1 && m.tones[0].period === null && m.tones[0].low === VMID && m.tones[0].high === VMID + 31, `${m.tones[0].low}-${m.tones[0].high}`);
  m = wav(b, 'PLAY "V1T16A"');
  check('V1 after V0: levels 30-32', m.tones[0].low === VMID - 1 && m.tones[0].high === VMID + 1, `${m.tones[0].low}-${m.tones[0].high}`);
  m = wav(b, 'PLAY "T2L16V31AP4V15CP4V5E"');
  const lv = [...new Set(m.events.filter((e) => e.dac && e.on).map((e) => e.v))].sort((x, y) => x - y);
  // (and the middle, 31, which every period writes twice, and a pause holds [BB bb10 snd-play-dac: 3 levels a note];
  // a pause after a note that ended on 0 rises to the middle, which the measures take as a crossing: the three notes
  // are the tones of more than two periods)
  const notes = m.tones.filter((t) => t.periods > 2).map((t) => t.period);
  check('volume changes within a string: only V31\'s, V15\'s and V5\'s levels written and the middle, a pause at the middle', notes.join() === [period(33), period(24), period(28)].join() && lv.join() === '0,16,26,31,36,46,62', `${notes.join(' ')}; ${lv.join(' ')}`);
}

// ---- what lasts: from one PLAY to the next, until RUN ----
{
  const b = boot();
  typeAll(b, ['PLAY "O4L8T4V5"']);
  let m = wav(b, 'PLAY "A"');
  const t = m.tones[0];
  check('O4 L8 T4 V5 last into the next PLAY', m.tones.length === 1 && cleanPeriods(m)[0] === period(45) && t.low === VMID - 5 && t.length < 8 * FIELD + 2000 && t.length > 7 * FIELD - 2000, `${t.period} ${t.low} ${t.length}`);
  typeAll(b, ['10 PLAY "A"']);
  m = wav(b, 'RUN');
  check('RUN gives the defaults back (O3 L4 T2, the default volume)', m.tones.length === 1 && cleanPeriods(m)[0] === period(33) && m.tones[0].low === 17 && m.tones[0].length > 31 * FIELD - 3000);
}

// ---- =var; and X var$; ----
{
  const b = boot();
  typeAll(b, ['A$="CDE":B$="GXA$;F":N=3:L=16:T=4']);
  let m = wav(b, 'PLAY "T8O2XA$;G"');
  check('X A$; plays the substring, then the rest', cleanPeriods(m).join() === [12, 14, 16, 19].map(period).join());
  m = wav(b, 'PLAY "T8O2XB$;C"');
  check('X nested: B$ runs A$ inside it', cleanPeriods(m).join() === [19, 12, 14, 16, 17, 12].map(period).join(), cleanPeriods(m).join(' '));
  m = wav(b, 'PLAY "O=N;L=L;T=T;A"');
  check('=var; for O, L and T', m.tones.length === 1 && cleanPeriods(m)[0] === period(33) && m.tones[0].length < 4 * FIELD + 2000 && m.tones[0].length > 3 * FIELD - 2000, `${m.tones[0] && m.tones[0].period} ${m.tones[0] && m.tones[0].length}`);
  m = wav(b, 'PLAY "T8O2N=N;"');
  check('=var; for N', m.tones.length === 1 && cleanPeriods(m)[0] === period(14));
  typeAll(b, ['C$="XC$;"']);
  b.type('PLAY "XC$;"\n'); b.waitOk({ limit: 20000 });
  check('X recursing without end: ?OM ERROR', last(b) === '?OM ERROR', last(b));
}

const total = tally();
console.log(`\n${total.n - total.fail}/${total.n} passed`);
process.exitCode = total.fail ? 1 : 0;
