// The config rules shared by profiles.js (which resolves a config's defaults) and machine.js (which checks a
// snapshot's config against a machine's). This module imports nothing, so both can use it without a cycle
// (profiles.js imports the machine families, which import machine.js).

// options every machine has
export const COMMON = { mameCompat: { values: [false, true], default: false } }; // reproduce MAME artefacts (comparisons only)

// The options a model takes, with the defaults filled in the way resolveConfig fills them: { key: { values, default } }.
// (no prototype: "constructor" is no option)
export const optionDefaults = (profileOptions) => Object.assign(Object.create(null), COMMON, profileOptions);

// Does a file's config agree with a machine's? -> why they differ, or null when they agree.
// Every key the FILE holds must hold the same value on the machine: those are the values that would run. A key the
// machine has and the file does NOT (an option added to a released model since the file was taken) agrees only when
// the machine sits at that option's power-on default, which is what a restored machine keeps anyway: restoreSnapshot
// builds it with createMachine, whose resolveConfig fills that default in. So an older file is not refused, and a
// machine set to a non-default value is still refused, as a file that says nothing about a key cannot have meant
// anything but the default. A key the file HAS that the model does not know is resolved separately
// (Session.checkedSnapshot) and is refused there, as before.
export const configMismatch = (defaults, snapConfig, machineConfig) => {
  for (const k of new Set([...Object.keys(snapConfig), ...Object.keys(machineConfig)])) {
    if (!Object.hasOwn(snapConfig, k)) continue;
    if (snapConfig[k] !== machineConfig[k]) return `snapshot needs ${k} = ${snapConfig[k]} (this machine has ${machineConfig[k]})`;
  }
  for (const k of Object.keys(machineConfig)) {
    if (Object.hasOwn(snapConfig, k)) continue;
    const taken = defaults[k] ? defaults[k].default : undefined;
    if (machineConfig[k] !== taken) return `snapshot predates the ${k} option (taken as ${taken}); this machine has ${k} = ${machineConfig[k]}`;
  }
  return null;
};
