// Touch joystick: the vector -> axis mapping (js/host/input.js), hand-computed values; and the stick's path
// into the machine compared with the gamepad's, on the same firmware reading the same port.
//
// Oracle: the mapping's expected values are worked out from the formulas in the brief by hand (centre 32,
// ends 0 and 63, DEAD_ZONE 0.25 on each axis, a push past the radius clamped per axis - not to the unit circle).
// The machine path is our own firmware: it scans PIA0 (the row port the joystick's button bit lives on) and
// records what it reads, so the touch stick and a gamepad can be compared by what the CPU itself saw. MAME has
// no touch panel, but the joystick port is already verified against MAME (tools/mame-diff/sam/spec.js
// hiresLockstep and the diag.asm axis reads), so the hardware here is not in question: only which path the
// page's input takes.
const path = require('path');
const Emu = require('./load')();
const { HostInput, DEAD_ZONE, STICK_RADIUS, stickVector, touchJoystickOffered, touchJoystickPorts, stickAxis } = require('../js/host/input.js');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log('ok   ', name, detail); };

const machine = (id, config) => { const m = Emu.createMachine(id, config); m.reset(true); return m; };
// the axis a dead-zone test needs: inside the zone -> 32, outside -> the axis formula
const axis = (v) => (Math.abs(v) < DEAD_ZONE ? 32 : Math.round((Math.max(-1, Math.min(1, v)) + 1) / 2 * 63));

// ---------------- the vector: pixels -> the -1..1 a pad reports ----------------
{
  const r = STICK_RADIUS;
  const v = (dx, dy) => stickVector(dx, dy).map((n) => Math.round(n * 1000) / 1000);
  check('a finger at the base is the stick at rest', JSON.stringify(v(0, 0)) === '[0,0]', JSON.stringify(v(0, 0)));
  check('a straight push to the travel radius is full deflection', JSON.stringify(v(r, 0)) === '[1,0]' && JSON.stringify(v(0, -r)) === '[0,-1]', JSON.stringify(v(r, 0)));
  check('half the travel radius is half deflection', JSON.stringify(v(r / 2, 0)) === '[0.5,0]', JSON.stringify(v(r / 2, 0)));
  // a pad's axes are independent, so a diagonal is full on both: the corner is (1,1), which the axis formula
  // turns into 63,63 (the pad's own corner, not a squashed circle: there is no touch-only rescale)
  check('a diagonal push is full on both axes, as a pad\'s corner is', JSON.stringify(v(r, r)) === '[1,1]', JSON.stringify(v(r, r)));
  // a push past the radius is clamped at each end, not compressed along its direction
  check('a push past the travel radius is clamped, not scaled', JSON.stringify(v(3 * r, 0)) === '[1,0]' && JSON.stringify(v(2 * r, 2 * r)) === '[1,1]', JSON.stringify(v(3 * r, 0)));
  // up the screen is -1 (the machines' 0 is up): a finger 56 px above the base is axis 0
  const m = machine('dragon64'), input = new HostInput(m, new Emu.KeyQueue());
  input.touchStick(0, -r);
  check('a finger up the screen drives the machines\' 0 (up)', m.joy[0][1] === 0, `${m.joy[0]}`);
  input.touchStick(0, r);
  check('a finger down the screen drives the machines\' 63 (down)', m.joy[0][1] === 63, `${m.joy[0]}`);
  input.touchStick(-r, 0);
  check('a finger left drives 0, right 63', m.joy[0][0] === 0, `${m.joy[0]}`);
  input.touchStick(r, 0);
  check('a finger right drives 63', m.joy[0][0] === 63, `${m.joy[0]}`);
  // the dead zone, at its edges: 0.24 of the radius centres, 0.26 deflects (to an axis value worked out
  // from 0.26: (0.26 + 1) / 2 * 63 = 39.69 -> 40; -0.26: (0.74) / 2 * 63 = 23.31 -> 23)
  input.touchStick(0.24 * r, 0);
  check('inside the dead zone the stick is centred', m.joy[0][0] === 32, `${m.joy[0]}`);
  input.touchStick(0.26 * r, 0);
  check('just outside the dead zone it deflects to the pad formula', m.joy[0][0] === 40, `${m.joy[0]}`);
  input.touchStick(-0.26 * r, 0);
  check('and to the left, the same formula the other side', m.joy[0][0] === 23, `${m.joy[0]}`);
  // a small diagonal whose components are each inside the zone stays centred (each axis is tested alone)
  input.touchStick(0.1 * r, -0.1 * r);
  check('a diagonal inside the zone is centred on both axes', m.joy[0][0] === 32 && m.joy[0][1] === 32, `${m.joy[0]}`);
  // releasing centres both axes
  input.touchStick(r, -r);
  input.touchStickRelease();
  check('letting go centres the stick', m.joy[0][0] === 32 && m.joy[0][1] === 32, `${m.joy[0]}`);
  // FIRE is the joystick's button bit, and it is joystick 0's (the right one)
  input.touchFire(true);
  check('FIRE is the right joystick\'s button', m.fire[0] === true && m.fire[1] === false, `${m.fire}`);
  input.touchFire(false);
  check('letting go drops it', m.fire[0] === false);
}

// ---------------- the dead zone's own boundary, exactly ----------------
// The zone is STRICT (`<` DEAD_ZONE): exactly DEAD_ZONE deflects, a hair less centres. A `<=` mutant passes every
// other case here (0.24 vs 0.26 straddles the boundary without touching it), so this is the case that kills it.
// axisValue(DEAD_ZONE) = round((0.25 + 1) / 2 * 63) = round(39.375) = 39.
{
  const just = DEAD_ZONE - 1e-9;
  check('exactly DEAD_ZONE deflects (strict <): 39, not centred', stickAxis(DEAD_ZONE) === 39, `${stickAxis(DEAD_ZONE)}`);
  check('exactly DEAD_ZONE to the left: 24, not centred', stickAxis(-DEAD_ZONE) === 24, `${stickAxis(-DEAD_ZONE)}`);   // (0.75)/2*63 = 23.6 -> 24
  check('a hair inside DEAD_ZONE still centres', stickAxis(just) === 32 && stickAxis(-just) === 32, `${stickAxis(just)},${stickAxis(-just)}`);
  // and the touch stick goes through the same function: the boundary reads the same on the machine
  const m = machine('dragon64'), input = new HostInput(m, new Emu.KeyQueue());
  input.touchStick(DEAD_ZONE * STICK_RADIUS, 0);
  const onEdge = m.joy[0][0];
  input.touchStick(just * STICK_RADIUS, 0);
  const inside = m.joy[0][0];
  check('the touch stick at the boundary: 39, a hair inside: centred', onEdge === 39 && inside === 32, `${onEdge},${inside}`);
}

// ---------------- the mapping agrees with the pads' ----------------
{
  const a = machine('coco'), b = machine('coco');
  const ia = new HostInput(a, new Emu.KeyQueue()), ib = new HostInput(b, new Emu.KeyQueue());
  // the same deflection through both paths: the stick's vector equals the pad's axes, so the machine sees the
  // same pair on both (the brief: the same dead-zone function, no touch-only rescale)
  for (const [x, y] of [[0, 0], [0.24, 0], [0.26, 0], [1, -1], [-0.6, 0.35], [0.5, 0.5]]) {
    ia.touchStick(x * STICK_RADIUS, y * STICK_RADIUS);
    // the pad reports the same vector directly
    ib.setGamepad(0, { axes: [x, y], buttons: [false, false] });
    const want = [axis(x), axis(y)];
    check(`stick (${x},${y}) maps as the pad does`, JSON.stringify(ia.m.joy[0]) === JSON.stringify(want) && JSON.stringify(ib.m.joy[0]) === JSON.stringify(want)
      && JSON.stringify(a.joy[0]) === JSON.stringify(b.joy[0]), `touch ${a.joy[0]} pad ${b.joy[0]} want ${want}`);
  }
}

// ---------------- the panel's offer: which machines, and which ports ----------------
{
  check('the Dragon 64 offers the stick', touchJoystickOffered(machine('dragon64')) === true);
  check('the CoCo 3 offers it', touchJoystickOffered(machine('coco3')) === true);
  check('the MC-10 has no joystick port: no stick offered', touchJoystickOffered(machine('mc10')) === false);
  check('the Matra Alice too', touchJoystickOffered(machine('alice')) === false);
  // a Hi-Res interface (or the Rat) takes the port it is in: the on-screen joystick has the other one
  const J = (m) => JSON.stringify(touchJoystickPorts(m));
  check('no interface: both ports are the on-screen joystick\'s (right 0, left 1)', J(machine('dragon64')) === '[0,1]' && J(machine('coco3')) === '[0,1]', J(machine('dragon64')));
  check('the MC-10 and the Alice: no port at all', J(machine('mc10')) === '[]' && J(machine('alice')) === '[]');
  const h = machine('coco3', { hires: 'tandy-right' });
  check('a Tandy Hi-Res interface in the right port: the left port only, and the joystick still offered', J(h) === '[1]' && touchJoystickOffered(h) === true, J(h));
  const h2 = machine('dragon64', { hires: 'max3-right' });
  check('a CoCo Max 3 interface in the right port: the left port only', J(h2) === '[1]', J(h2));
  const rat = machine('coco', { hires: 'rat-right' });
  check('The Rat in the right port: the left port only', J(rat) === '[1]', J(rat));
  const l = machine('dragon64', { hires: 'tandy-left' });
  check('an interface in the left port: the right port only', J(l) === '[0]' && touchJoystickOffered(l) === true, J(l));
}

// ---------------- the D-pad: a full push, 0, 32 or 63 on each axis; the left port ----------------
{
  const m = machine('dragon64'), input = new HostInput(m, new Emu.KeyQueue());
  input.touchDpad(1, 0);
  check('the D-pad right is the axis\'s end, 63, the other axis centred', JSON.stringify(m.joy[0]) === '[63,32]', `${m.joy[0]}`);
  input.touchDpad(-1, -1);
  check('the D-pad up-left is 0 on both axes (a diagonal is a full push on both)', JSON.stringify(m.joy[0]) === '[0,0]', `${m.joy[0]}`);
  input.touchDpad(0, 1);
  check('the D-pad down is 63 down, centred across', JSON.stringify(m.joy[0]) === '[32,63]', `${m.joy[0]}`);
  input.touchDpad(0, 0);
  check('the D-pad let go centres both axes', JSON.stringify(m.joy[0]) === '[32,32]', `${m.joy[0]}`);
  // the left port: the stick, the D-pad and FIRE all go to joystick 1 (FIRE is PA1), and the right one is let go of
  input.touchDpad(1, 1);
  input.touchFire(true);
  input.setTouchPort(1);
  check('changing port lets go of the right joystick (centred, FIRE up)', JSON.stringify(m.joy[0]) === '[32,32]' && m.fire[0] === false, `${m.joy[0]} ${m.fire}`);
  input.touchDpad(-1, 0);
  input.touchFire(true);
  check('on the left port the D-pad and FIRE drive joystick 1, and joystick 0 is left alone',
    JSON.stringify(m.joy[1]) === '[0,32]' && m.fire[1] === true && m.fire[0] === false && JSON.stringify(m.joy[0]) === '[32,32]', `${m.joy} ${m.fire}`);
  input.touchStick(STICK_RADIUS, 0);
  check('the analogue stick on the left port too', m.joy[1][0] === 63, `${m.joy[1]}`);
  input.setTouchPort(0);
  check('back to the right port: the left one is let go of', JSON.stringify(m.joy[1]) === '[32,32]' && m.fire[1] === false, `${m.joy[1]} ${m.fire}`);
}

// ---------------- FIRE reaches the CPU on the joystick's row, as the gamepad's does ----------------
// Our firmware (tools/mame-diff/sam/fire-scan.asm, in the BASIC socket; this test is what runs it): it
// sets PIA0 up as the machine's own scan does and stores the row byte with no button down and again once one
// shows. Joystick 0's button pulls PA0 low and joystick 1's PA1 (cocopia.js), so the byte names the button that
// was down. The touch FIRE and a gamepad's button must leave the firmware the same byte: that is the check that
// the two paths meet the machine in the same place.
const { assembleFile } = require('../tools/mame-diff/lib/firmware');
const FW_ASM = assembleFile(path.join(__dirname, '../tools/mame-diff/sam/fire-scan.asm'), '6809');
const slotFor = { dragon64: 0x4000, coco3: 0x8000 };
const runFire = (id, press) => {
  const rom = new Uint8Array(slotFor[id]).fill(0xFF);
  rom.set(FW_ASM.segments[0].data, 0);
  const s = new Emu.Session();
  s.switchMachine(id);
  s.shownMachine.setRoms({ basic: rom });
  s.shownMachine.reset(true);
  s.shownMachine.cpu.jump(FW_ASM.exec);
  for (let i = 0; i < 3; i++) s.advance(1000 / s.shownMachine.fps + 0.01);
  if (press) press(s.shownMachine);
  for (let i = 0; i < 4; i++) s.advance(1000 / s.shownMachine.fps + 0.01);
  const base = FW_ASM.symbols.get('MARK');
  return { m: s.shownMachine, base };
};
for (const id of ['dragon64', 'coco3']) {
  const idle = runFire(id, null);
  check(`${id}: the firmware ran`, idle.m.ram[idle.base] === 0x5A, `$${idle.m.ram[idle.base].toString(16)}`);
  check(`${id}: no button, both button rows high`, (idle.m.ram[idle.base + 1] & 0x03) === 0x03, `$${idle.m.ram[idle.base + 1].toString(16)}`);
  const byTouch = runFire(id, (m) => { const input = new HostInput(m, new Emu.KeyQueue()); input.touchFire(true); });
  const byPad = runFire(id, (m) => { const input = new HostInput(m, new Emu.KeyQueue()); input.setGamepad(0, { axes: [0, 0], buttons: [true, false] }); });
  check(`${id}: the firmware saw the touch FIRE on PA0`, byTouch.m.ram[byTouch.base + 3] === 0xA5 && (byTouch.m.ram[byTouch.base + 2] & 0x01) === 0,
    `$${byTouch.m.ram[byTouch.base + 2].toString(16)} done $${byTouch.m.ram[byTouch.base + 3].toString(16)}`);
  check(`${id}: the gamepad's button reads exactly as the touch FIRE did`, byTouch.m.ram[byTouch.base + 2] === byPad.m.ram[byPad.base + 2],
    `touch $${byTouch.m.ram[byTouch.base + 2].toString(16)} pad $${byPad.m.ram[byPad.base + 2].toString(16)}`);
  check(`${id}: the first reading is the one with nothing down (both button bits high)`, (byTouch.m.ram[byTouch.base + 1] & 0x03) === 0x03,
    `$${byTouch.m.ram[byTouch.base + 1].toString(16)}`);
}
// the left joystick's button is PA1, a different bit: the firmware's wait is on either bit, so it shows PA1 low
// and PA0 high. (The touch stick sets joystick 0's only - one stick, the right joystick - so this is the pad alone.)
{
  const p = runFire('dragon64', (m) => { const input = new HostInput(m, new Emu.KeyQueue()); input.setGamepad(1, { axes: [0, 0], buttons: [false, false, true] }); });
  check('dragon64: the left joystick\'s button is PA1, not PA0', p.m.ram[p.base + 3] === 0xA5 && (p.m.ram[p.base + 2] & 0x02) === 0 && (p.m.ram[p.base + 2] & 0x01) === 0x01,
    `$${p.m.ram[p.base + 2].toString(16)}`);
}

// ---------------- the welcome menu's taps never reach it in joystick mode ----------------
// That is the page's rule (js/ui/screen.js checks page.touchKeys.stickActive before a tap becomes a menu
// choice); the page-level behaviour is in tools/browser-check.js (touchJoystickChecks), where a tap on the
// menu's lines during a joystick session must not start the demo.

// ---------------- "This program reads the joystick.": the machine counts comparator reads ----------------
// Our own firmware (no ROM), in the BASIC socket: it turns the sound off (PIA1 CB2 low), picks a joystick and axis with
// the mux (PIA0 CB2, CA2), then steps the DAC up from 0, reading PIA0 PA7 after each step, until the comparator says the
// stick is below the DAC -- a joystick routine's ramp. It stores the step it stopped at, then halts. Oracle: the
// comparator (cocopia.js: PA7 high while the pot >= the DAC) gives the stop for each stick position by hand: a stick at
// 63 never drops below a DAC of 0..63 (64 reads, stop 64); at 32, the first DAC above it is 33 (34 reads, stop 33).
// The count is the page's hint (js/ui/touch-keys.js, JOY_READS); the keyboard scan alone (fire-scan.asm) and the same
// ramp with the sound on must not count.
const ramp = ({ left = false, soundOn = false } = {}) => Emu.assemble([
  ' ORG $8000',
  'RESET ORCC #$50',
  ' LDS #$0F00',
  ' CLR $FF21',
  ' LDA #$FC',
  ' STA $FF20',          // PIA1 A: the DAC's six bits outputs
  ' LDA #$34',
  ' STA $FF21',
  ` LDA #${soundOn ? '$3C' : '$34'}`,
  ' STA $FF23',          // PIA1 CB2: the sound off (low) or on (high)
  ' CLR $FF01',
  ' CLR $FF00',          // PIA0 A: all inputs
  ' LDA #$34',
  ' STA $FF01',          // PIA0 CA2 low: the X axis
  ` LDA #${left ? '$3C' : '$34'}`,
  ' STA $FF03',          // PIA0 CB2: the right joystick (low) or the left (high)
  ' CLRB',
  'LOOP TFR B,A',
  ' LSLA',
  ' LSLA',
  ' STA $FF20',          // the DAC at step B
  ' LDA $FF00',          // PA7: the pot at or above the DAC
  ' BPL DONE',
  ' INCB',
  ' CMPB #64',
  ' BNE LOOP',
  'DONE STB $0200',
  ' LDA #$A5',
  ' STA $0201',
  'HALT BRA HALT',
  ' ORG $BFFE',
  ' FDB RESET',
].join('\n') + '\n', '6809');
const runRamp = (opts, set) => {
  const asm = ramp(opts);
  if (!asm.ok) return { error: asm.errors.map((e) => `${e.line}: ${e.message}`).join(' | ') };
  const rom = new Uint8Array(0x4000).fill(0xFF);
  for (const seg of asm.segments) rom.set(seg.data, seg.addr - 0x8000);
  const s = new Emu.Session();
  s.switchMachine('dragon64');
  const m = s.shownMachine;
  m.setRoms({ basic: rom });
  m.reset(true);
  if (set) set(new HostInput(m, new Emu.KeyQueue()));
  const from = m.joyProbe.reads;
  for (let i = 0; i < 3; i++) s.advance(1000 / m.fps + 0.01);
  return { m, reads: m.joyProbe.reads - from, stop: m.ram[0x200], done: m.ram[0x201] };
};
{
  const right = runRamp({}, (i) => i.touchDpad(1, 0));
  check('the ramp firmware assembles and runs to its end', !right.error && right.done === 0xA5, right.error || `$${(right.done || 0).toString(16)}`);
  check('a stick held right (63): the ramp never drops below it, 64 reads, each counted', right.stop === 64 && right.reads === 64, `stop ${right.stop} reads ${right.reads}`);
  const centre = runRamp({});
  check('a centred stick (32): the ramp stops at 33 after 34 reads, each counted', centre.stop === 33 && centre.reads === 34, `stop ${centre.stop} reads ${centre.reads}`);
  check('either is past the hint\'s threshold (8 reads)', right.reads >= 8 && centre.reads >= 8);
  const left = runRamp({ left: true }, (i) => { i.setTouchPort(1); i.touchDpad(-1, 0); });
  check('the left port\'s D-pad, read through the mux: the ramp stops at once (0 < 1)', left.stop === 1 && left.reads === 2, `stop ${left.stop} reads ${left.reads}`);
  const sound = runRamp({ soundOn: true });
  // (the sound enable, PIA1 CB2, is the counter's heuristic only: the comparator answers either way, and the stop is the same)
  check('the same ramp with the sound enabled (PIA1 CB2 high) counts nothing', sound.stop === 33 && sound.reads === 0, `stop ${sound.stop} reads ${sound.reads}`);
  // the keyboard scan alone: fire-scan.asm reads PIA0 A again and again without moving the DAC
  const scan = runFire('dragon64', null);
  check('a keyboard scan alone is not a joystick read (at most the first read, from no DAC seen yet)', scan.m.joyProbe.reads <= 1, `${scan.m.joyProbe.reads}`);
}

// ---------------- the panel's own words and settings (js/ui/touch-layout.js, no DOM) ----------------
const layoutChecks = async () => {
  const L = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'js/ui/touch-layout.js')).href);
  const S = (v) => JSON.stringify(L.joySettings(v));
  check('joystick settings: nothing stored is the right port, the D-pad, FIRE on the right', S(null) === '{"port":0,"shape":"dpad","fireLeft":false}', S(null));
  check('joystick settings: a stored choice comes back', S('{"port":1,"shape":"analogue","fireLeft":true}') === '{"port":1,"shape":"analogue","fireLeft":true}');
  check('joystick settings: bad values fall back field by field', S('{"port":7,"shape":"wheel","fireLeft":"yes"}') === '{"port":0,"shape":"dpad","fireLeft":false}' && S('not json') === S(null));
  check('the summary under the pad', L.joySummary(L.joySettings(null)) === 'Right joystick · D-pad' && L.joySummary({ port: 1, shape: 'analogue' }) === 'Left joystick · Analogue stick');
  const A = (n) => JSON.stringify(L.dirAxes(n));
  check('a direction as axes: up -1, down 1, left -1, right 1', A(['UP']) === '[0,-1]' && A(['DOWN', 'RIGHT']) === '[1,1]' && A(['UP', 'LEFT']) === '[-1,-1]' && A([]) === '[0,0]');
};
layoutChecks().then(async () => {
  const { JOY_READS } = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'js/ui/touch-layout.js')).href);
  check('the hint\'s threshold is 8 reads: under a ramp\'s 34, over a stray read', JOY_READS === 8, `${JOY_READS}`);
  console.log(`\n${n - fail}/${n} touch joystick checks passed`);
  process.exitCode = fail ? 1 : 0;
});
