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

// The ids of the first so many steps. Steps are done in order, so ticking one
// ticks those before it, and unticking one unticks those after it.
export function doneUpTo(steps, count) {
  return new Set(steps.slice(0, count).map((step) => step.id));
}

// Up to version 1.1.0, progress was saved as positions in the list of steps
export function readProgress(data, steps) {
  if (!data) return null;
  const ids = new Set(data.done || (data.completedSteps || []).map((index) => steps[index]?.id));
  const at = data.done ? steps.findIndex((step) => step.id === data.at) : data.stepIndex;
  // Everything before the last tick counts as done. Older versions could
  // leave gaps, and so can adding a step to the pattern.
  const count = steps.findLastIndex((step) => ids.has(step.id)) + 1;
  return {
    done: doneUpTo(steps, count),
    at: steps[at] ? at : count,
    lastUpdated: data.lastUpdated || 0,
  };
}

// Where to carry on from: the step you were on, or the end when everything's ticked
export function resumeAt({ steps, done, at }) {
  return done.size >= steps.length ? steps.length : at;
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
