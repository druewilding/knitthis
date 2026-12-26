// What's saved on this device: the ticks for each pattern and size, the
// materials gathered, and the reader's preferences.

const PROGRESS = "knitthis_progress_";
const KIT = "knitthis_kit_";
const SETTINGS = "knitthis_settings";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Private browsing or a full disk: carry on without saving
    console.warn("Couldn't save:", error);
  }
}

function progressKey(file, size) {
  return `${PROGRESS}${file}_${size?.name || "default"}`;
}

// Up to version 1.1.0, progress was saved as positions in the list of steps
export function readProgress(data, steps) {
  if (!data) return null;
  const ids = data.done || (data.completedSteps || []).map((index) => steps[index]?.id);
  const done = new Set(ids);
  const at = data.done ? steps.findIndex((step) => step.id === data.at) : data.stepIndex;
  const firstLeft = steps.findIndex((step) => !done.has(step.id));
  return {
    // Only steps the pattern still has
    done: new Set(steps.filter((step) => done.has(step.id)).map((step) => step.id)),
    at: steps[at] ? at : firstLeft < 0 ? steps.length : firstLeft,
    lastUpdated: data.lastUpdated || 0,
  };
}

// The first step that isn't ticked, from a place in the pattern
export function nextLeft(steps, done, from = 0) {
  const index = steps.findIndex((step, i) => i >= from && !done.has(step.id));
  return index < 0 ? steps.length : index;
}

// Where to carry on from: the step you were on, or the first one left if
// you'd reached the end. When everything's ticked, that's the end.
export function resumeAt({ steps, done, at }) {
  if (done.size >= steps.length) return steps.length;
  return at < steps.length ? at : nextLeft(steps, done);
}

// The step to be on after ticking or unticking some in the list. `done` has
// the change in it already.
export function placeAfterTicks({ steps, done, at }, indexes, ticked) {
  // Unticking a step means going back to it, if you were past it
  if (!ticked) return Math.min(at, ...indexes);
  // Filling in a step you skipped doesn't lose your place
  const last = Math.max(...indexes);
  if (last < at && at < steps.length && !done.has(steps[at].id)) return at;
  // Otherwise carry on after it, as Done does, or go back for any you skipped
  const next = nextLeft(steps, done, last + 1);
  return next < steps.length ? next : nextLeft(steps, done);
}

export function loadProgress(file, size, steps) {
  return readProgress(read(progressKey(file, size)), steps);
}

export function saveProgress(file, size, sizeIndex, steps, { done, at }) {
  write(progressKey(file, size), {
    done: [...done],
    at: steps[at]?.id ?? null,
    sizeIndex,
    lastUpdated: Date.now(),
  });
}

export function clearProgress(file, size) {
  localStorage.removeItem(progressKey(file, size));
}

export function loadKit(file) {
  return new Set(read(KIT + file) || []);
}

export function saveKit(file, kit) {
  write(KIT + file, [...kit]);
}

export function loadSettings() {
  return read(SETTINGS) || {};
}

export function saveSettings(settings) {
  write(SETTINGS, settings);
}
