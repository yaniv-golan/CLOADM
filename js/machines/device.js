/*
 * Device: the base class for anything plugged into a machine (a cartridge, an input module, a controller).
 * The interface and the bus it plugs into are described in js/machines/bus.js; this file holds only the base
 * class, so a device can subclass it without importing the registry that lists it.
 */
class Device {
  constructor(type) { this.type = type; this.id = type; this.host = null; }
  attach(host) { this.host = host; }
  // taken out of the machine (ejected, or replaced): let go of the host. A device that holds lines, timers or
  // media drops its lines, cancels its events and commits its media first, then calls this.
  detach() { this.host = null; }
  reset() { }
  rom() { return null; }
  readIO() { return undefined; }
  writeIO() { }
  twiddleQ() { }
  syncAudio() { }
  get cartLineFollowsQ() { return false; }
  // How this device's sound reaches the machine's one mixer (Machine.mixCartAudio), which works in the machine's
  // own units: its DAC's level 1 is MAME's 63/16 x 0.125 (js/machines/alpha.js MAME_UNIT).
  //   'machine' - the machine's sound path carries it, or MAME mixes it into the machine's speaker, so its level is
  //               already in those units. The Speech/Sound Pak (gated by the CoCo sound mux) is this: its MAME
  //               recording is matched sample by sample in the machine's units, 0 LSB (tools/mame-diff/ssc/audio.js,
  //               tolerance 2).
  //   'own'     - MAME gives it a speaker of its own, summed into the recording at unity in MAME's stream units
  //               (sound.cpp:1533-1534), so its level joins the machine's at unity in THOSE units: the device divides
  //               its own stream by MAME_UNIT as it reports, and the machine's one conversion to MAME's scale then
  //               covers both. The SuperSprite FM+ (dragon_msx2.cpp:120), the Games Master (coco_gmc.cpp:56-57) and
  //               the Orchestra-90 (coco_orch90.cpp:119-122) are these.
  get speaker() { return 'machine'; }
  // whether the device can assert HALT on its slot (only the CoCo FDC's `cocofdc`: "HALT enable" in the drive select
  // latch, while the data register waits for DRQ). A machine with none attached need not keep the CoCo 3's bus log
  // (js/machines/halt-replay.js logBus), and one that gets such a device later starts it from the devicesAttached hook.
  // A Multi-Pak answers for the cartridges in its slots.
  get canHalt() { return false; }
  saveState() { return {}; }
}

export { Device };
