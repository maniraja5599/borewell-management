// The files that turn speech into words on the phone (owner, 1 Jan 2027: "Chittu: voice input"; tinyasr, Apache License 2.0, public/voice/README.txt).
// A name holds the start of the file's sha256, so a new file is a new name. `sha` is checked at the build (scripts/voiceFiles.mjs); on the
// phone the check is inside the file itself (gzip).
export const EAR = { name: 'ear-feaf674f.wasm', size: 885977 };
export const EAR_FAST = { name: 'ear-fast-02f5b68c.wasm', size: 881201 }; // newer Chrome: about a third faster
export const PAUSE = { name: 'pause-4f4fd094.bin', size: 1936861 };
const SOUTH = { name: 'ta-te-kn-ml-650a602c.bin', size: 38749394, sha: '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853', from: 'ta-te-kn-ml.tzf.gz' };
const ENGLISH = { name: 'en-ru-uk-5215d4e6.bin', size: 33400935, sha: '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53', from: 'en-ru-uk.tzf.gz' };
const HINDI = { name: 'hi-mr-ur-e3e961db.bin', size: 31845582, sha: 'e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed', from: 'hi-mr-ur.tzf.gz' };
export const PACKS = [SOUTH, ENGLISH, HINDI];
/** [language, its name, its file], the most used first. */
export const SPEAK = [['ta', 'Tamil', SOUTH], ['en', 'English', ENGLISH], ['hi', 'Hindi', HINDI], ['te', 'Telugu', SOUTH], ['kn', 'Kannada', SOUTH], ['ml', 'Malayalam', SOUTH]];
export const packOf = (lang) => SPEAK.find(([k]) => k === lang)?.[2] || null;
export const nameOf = (lang) => SPEAK.find(([k]) => k === lang)?.[1] || '';

export const PART = 4 * 1024 * 1024;
/** A file comes in parts of 4 MB, each kept as soon as it is here: a signal that goes away loses little (pure). */
export const partsOf = (f, base) => Array.from({ length: Math.ceil(f.size / PART) }, (_, i) => ({ key: `${base}${f.name}?part=${i}`, from: i * PART, to: Math.min(f.size, (i + 1) * PART) - 1 }));
