/**
 * Audio disabled — keep a tiny no-op API so call sites stay safe.
 * Catchphrases render on-screen only (see phrases.ts + engine announcer).
 */

import { pickPhrase, type PhraseMoment } from "./phrases";

export type SfxKind = string;

export function unlockAudio() {}
export function isAudioUnlocked() {
  return false;
}
export function setMuted(_m: boolean) {}
export function toggleMute() {
  return true;
}
export function pitchForId(_id: string) {
  return 0;
}
export function kindFromMoveSfx(sfx: string) {
  return sfx;
}
export function playSfx(
  _kind: SfxKind,
  _opts?: { characterId?: string; pan?: number; volume?: number },
) {}
export function playMoveStart(_moveSfx: string, _characterId: string, _pan = 0) {}
export function playMoveHit(_moveSfx: string, _characterId: string, _pan = 0) {}

/** Returns phrase text for HUD only — no speech / no SFX. */
export function speakPhrase(
  characterId: string,
  moment: PhraseMoment,
  _opts?: { force?: boolean },
): string {
  return pickPhrase(characterId, moment);
}

export function installAudioLifecycle() {
  return () => {};
}
