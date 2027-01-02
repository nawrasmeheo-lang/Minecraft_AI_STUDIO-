import { evaluateTrack, normalizeTrack } from './AnimationKernel.js';

/**
 * Evaluate a track as a seamless loop over [0, durationFrames).
 * Keys may start after frame zero; the final segment interpolates from the
 * last key to the first key in the next cycle.
 */
export function evaluateLoopedTrack(track, frame, durationFrames) {
  if (!Number.isSafeInteger(durationFrames) || durationFrames < 1 || durationFrames > 36000) {
    throw new Error('Invalid loop duration');
  }
  if (!Number.isFinite(frame)) throw new Error('Invalid loop frame');

  const normalized = normalizeTrack(track);
  if (normalized.keys.some(key => key.frame >= durationFrames)) {
    throw new Error('Loop key is outside the loop duration');
  }
  if (!normalized.keys.length) return null;
  if (normalized.keys.length === 1) return [...normalized.keys[0].value];

  const cycleFrame = ((frame % durationFrames) + durationFrames) % durationFrames;
  const first = normalized.keys[0];
  const last = normalized.keys.at(-1);
  const sampleFrame = cycleFrame < first.frame ? cycleFrame + durationFrames : cycleFrame;
  const loopTrack = {
    ...normalized,
    keys: [...normalized.keys, { ...first, frame: first.frame + durationFrames }]
  };
  // evaluateTrack clamps outside the key range; the virtual first key closes
  // the seam without changing the stored/source track.
  if (sampleFrame > last.frame && sampleFrame < first.frame + durationFrames) {
    return evaluateTrack(loopTrack, sampleFrame);
  }
  return evaluateTrack(normalized, sampleFrame);
}
