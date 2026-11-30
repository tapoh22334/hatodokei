// Bundled voices, in menu order. voices.json is also read by
// src-tauri/build.rs to embed each voice's 24 files, so a voice offered here
// always has audio and vice versa.
import bundled from "./voices.json";

export const RANDOM_VOICE = "#ランダム";

export const voices: { value: string; label: string }[] = [
  ...bundled.map(({ value, label }) => ({ value, label })),
  { value: RANDOM_VOICE, label: RANDOM_VOICE },
];
