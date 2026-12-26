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
