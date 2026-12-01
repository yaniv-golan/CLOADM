/* The 6-bit DAC's midpoint, and the one conversion from our machine's sound level to the level MAME's recording
 * stores. Shared by the Speech/Sound Pak's two audio comparisons (audio.js for the AY, speech-audio.js for the
 * SP0256), so the conversion has one definition.
 *
 * Our machine's level runs 0..1 over the DAC's range (js/machines/cocopia.js: level `d` is DAC code d / 63). MAME's
 * speaker is centred: the DAC's midpoint, code 32 of 63, is SILENCE, and a WAV sample stores (levelAtDacCode - 32/63)
 * x 32767. So a level AT the midpoint (32/63) is MAME's 0, and the Conversion is level - 32/63, clamped, x 32767.
 *
 * 32/63 x 32767 = 16,643.6, the constant every comparison here sees as an offset when it is missing: speech-audio.js
 * recorded the parent model "16644 LSB off at every sample once mux 2 held the 0x20 bias (the 547 fix)". The stage's
 * 0f08cea4 made the DAC's mux-2 bias report 32/63 (the midpoint, silence) instead of 0; the AY comparison
 * (audio.js) was then 16,644 LSB off at every sample until it applied this conversion, as the speech one already did.
 *
 * This is a comparison's units, not the emulator: the emulator reports the level the hardware holds, and a
 * comparison converts it to what MAME's recording would store. It is the same for every model.
 *
 * What a sample of 0 means: a RECORDING value of 0 is the silence level 32/63, and has nothing to do with "the
 * level is 0". Level 0 converts to -16,643 (the midpoint subtracted), so a test for "nothing is heard" must look at
 * the LEVEL (== 0), not at a converted sample (== 0). speech-audio.js's mux-opening test does exactly that.
 */
const DAC_MIDPOINT = 32 / 63;
const FULL_SCALE = 32767;

// our level (0..1 over the DAC's range) -> the Int16 value MAME's recording stores for it
function levelToMame(level) {
  return Math.trunc(Math.max(-1, Math.min(1, Math.fround(level - DAC_MIDPOINT))) * FULL_SCALE);
}

module.exports = { DAC_MIDPOINT, FULL_SCALE, levelToMame };
