// Pattern list (loaded dynamically from patterns/index.json)
let PATTERNS = [];

// App state
let currentPatternFile = null;
let currentPattern = null;
let currentSize = null;
let currentSizeIndex = 0;
let flattenedSteps = [];
let currentStepIndex = 0;
let completedSteps = new Set();

// Storage key prefix
const STORAGE_KEY = "knitthis_progress_";

// DOM Elements
const views = {
  patternList: document.getElementById("pattern-list-view"),
  patternInfo: document.getElementById("pattern-info-view"),
  step: document.getElementById("step-view"),
  overview: document.getElementById("overview-view"),
};

// Utility: Load YAML file
async function loadYAML(filePath) {
  const response = await fetch(filePath);
  const text = await response.text();
  return jsyaml.load(text);
}

// Storage functions
function getProgressKey() {
  const sizeName = currentSize?.name || "default";
  return `${STORAGE_KEY}${currentPatternFile}_${sizeName}`;
}

function saveProgress() {
  const data = {
    stepIndex: currentStepIndex,
    completedSteps: Array.from(completedSteps),
    sizeIndex: currentSizeIndex,
    lastUpdated: Date.now(),
  };
  localStorage.setItem(getProgressKey(), JSON.stringify(data));
}

function loadProgress() {
  const data = localStorage.getItem(getProgressKey());
  if (data) {
    const parsed = JSON.parse(data);
    currentStepIndex = parsed.stepIndex || 0;
    completedSteps = new Set(parsed.completedSteps || []);
    return true;
  }
  return false;
}

function clearProgress() {
  localStorage.removeItem(getProgressKey());
}

function getAllProgress() {
  const progress = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith(STORAGE_KEY)) {
      const data = JSON.parse(localStorage.getItem(key));
      // Extract pattern file from key
      const patternKey = key.replace(STORAGE_KEY, "");
      progress[patternKey] = data;
    }
  }
  return progress;
}

// The views inside a pattern, which share its header and tabs
const PATTERN_VIEWS = ["patternInfo", "overview", "step"];

// Show a view, hide others
function showView(viewName) {
  Object.values(views).forEach((v) => v.classList.add("hidden"));
  views[viewName].classList.remove("hidden");

  const inPattern = PATTERN_VIEWS.includes(viewName);
  document.getElementById("pattern-header").classList.toggle("hidden", !inPattern);
  document.querySelectorAll(".pattern-tabs [data-view]").forEach((tab) => {
    const active = tab.dataset.view === viewName;
    tab.classList.toggle("klods-tabs__tab--active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });

  // The footer is only on the home page
  document.getElementById("site-footer").classList.toggle("hidden", viewName !== "patternList");
  window.scrollTo(0, 0);
}

// The pattern's name and size, above the tabs
function renderPatternHeader() {
  document.getElementById("pattern-title").textContent = currentPattern?.name || "";
  document.getElementById("pattern-size").textContent = currentSize?.name || "";
}

// The third tab says which step you're on, or that you've finished
function updateStepTab() {
  const done = flattenedSteps.length > 0 && currentStepIndex >= flattenedSteps.length;
  document.getElementById("step-tab").textContent = done ? "Finished" : `Step ${currentStepIndex + 1}`;
}

// Pick up the saved progress for this pattern and size, or start at the beginning
function loadSavedState() {
  flattenPattern();
  if (!loadProgress()) {
    currentStepIndex = 0;
    completedSteps.clear();
  }
}

function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// The skill level, as a klods badge, coloured from easiest to hardest
const SKILL_BADGES = {
  beginner: "success",
  easy: "info",
  intermediate: "warning",
  advanced: "danger",
  expert: "accent",
};

function skillBadge(skillLevel) {
  if (skillLevel === undefined || skillLevel === null || skillLevel === "") return "";
  const level = String(skillLevel);
  const variant = SKILL_BADGES[level.toLowerCase().trim()];
  const modifier = variant ? ` klods-badge--${variant}` : "";
  return `<span class="klods-badge${modifier}">${escapeHtml(level)}</span>`;
}

// Cache for pattern metadata
const patternCache = {};

// Load pattern metadata (lightweight, just for list display)
async function loadPatternMetadata(file) {
  if (patternCache[file]) return patternCache[file];
  try {
    const pattern = await loadYAML(`patterns/${file}`);
    patternCache[file] = pattern;
    return pattern;
  } catch (e) {
    console.error("Failed to load pattern metadata:", file, e);
    return null;
  }
}

// Render pattern list
async function renderPatternList() {
  const container = document.getElementById("pattern-list");
  const allProgress = getAllProgress();

  // Load all pattern metadata
  const patternData = await Promise.all(
    PATTERNS.map(async (p) => ({
      ...p,
      metadata: await loadPatternMetadata(p.file),
    }))
  );

  container.innerHTML = patternData
    .map((p) => {
      // Check if there's any saved progress for this pattern
      const progressKeys = Object.keys(allProgress).filter((k) => k.startsWith(p.file));
      let progressHtml = "";

      if (progressKeys.length > 0) {
        progressKeys.forEach((key) => {
          const prog = allProgress[key];
          const sizeName = key.replace(p.file + "_", "");
          const stepNum = prog.stepIndex + 1;
          progressHtml += `
                    <div class="klods-card__footer">
                        <span class="progress-text">${sizeName}: Step ${stepNum}</span>
                        <button type="button" class="klods-button klods-button--primary klods-button--sm resume-btn" data-file="${p.file}" data-size-index="${prog.sizeIndex}">Resume</button>
                    </div>
                `;
        });
      }

      // Description
      const description = p.metadata?.description || "Tap to view pattern";

      return `
            <article class="klods-card klods-card--clickable pattern-card">
                <div class="pattern-card__header">
                    <h2 class="klods-card__title pattern-card__title">
                        <button type="button" class="klods-card__link" data-file="${p.file}">${p.metadata?.name || p.name}</button>
                    </h2>
                    ${skillBadge(p.metadata?.skillLevel)}
                </div>
                <p class="klods-muted klods-line-clamp-2 pattern-card__description">${description}</p>
                ${progressHtml}
            </article>
        `;
    })
    .join("");

  // The card's title button, which covers the whole card, opens the pattern
  container.querySelectorAll(".klods-card__link").forEach((button) => {
    button.addEventListener("click", () => go(patternUrl("patternInfo", button.dataset.file, 0)));
  });

  // Resume buttons
  container.querySelectorAll(".resume-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const sizeIndex = parseInt(btn.dataset.sizeIndex) || 0;
      go(patternUrl("step", btn.dataset.file, sizeIndex));
    });
  });
}

// Load a pattern and its size, ready for any of its views
async function loadPattern(file, sizeIndex = 0) {
  currentPatternFile = file;
  currentPattern = await loadYAML(`patterns/${file}`);

  // Set up size, falling back to the first one if it isn't there
  const sizes = currentPattern.sizes || [];
  currentSizeIndex = sizes[sizeIndex] ? sizeIndex : 0;
  currentSize = sizes[currentSizeIndex] || {};
  renderPatternHeader();
}

// Render pattern info/metadata
function renderPatternInfo() {
  const p = currentPattern;

  let html = "";

  if (p.description) {
    html += `<p>${p.description}</p>`;
  }

  // Quick facts, like the skill level, in a row of badges
  if (p.skillLevel) {
    html += `<div class="klods-cluster klods-cluster--gap-2">${skillBadge(p.skillLevel)}</div>`;
  }

  // Techniques list
  if (p.techniques && p.techniques.length > 0) {
    html += '<h2 class="klods-eyebrow">Techniques</h2><ul>';
    p.techniques.forEach((t) => {
      html += `<li>${t}</li>`;
    });
    html += "</ul>";
  }

  if (p.notes) {
    html += `<h2 class="klods-eyebrow">Notes</h2><p>${p.notes}</p>`;
  }

  if (p.materials) {
    html += '<h2 class="klods-eyebrow">Materials</h2><ul>';
    p.materials.forEach((m) => {
      if (typeof m === "string") {
        html += `<li>${m}</li>`;
      } else {
        html += `<li>${m.name}${m.amount ? ": " + m.amount : ""}${m.type ? " (" + m.type + ")" : ""}</li>`;
      }
    });
    html += "</ul>";
  }

  if (p.gauge) {
    html += `<h2 class="klods-eyebrow">Gauge</h2><p>${p.gauge.stitches} sts × ${p.gauge.rows} rows = ${p.gauge.unit || "10cm"}</p>`;
  }

  if (p.abbreviations) {
    html += '<h2 class="klods-eyebrow">Abbreviations</h2><dl class="klods-dl klods-dl--inline">';
    Object.entries(p.abbreviations).forEach(([abbr, meaning]) => {
      html += `<dt class="klods-dt">${abbr}</dt><dd class="klods-dd">${meaning}</dd>`;
    });
    html += "</dl>";
  }

  document.getElementById("pattern-info").innerHTML = html;

  // Size selector
  const sizeSelector = document.getElementById("size-selector");
  const sizeSelect = document.getElementById("size-select");

  if (p.sizes && p.sizes.length > 0) {
    sizeSelect.innerHTML = p.sizes.map((s, i) => `<option value="${i}">${s.name}</option>`).join("");
    sizeSelect.value = currentSizeIndex;
    currentSize = p.sizes[currentSizeIndex];
    sizeSelector.classList.remove("hidden");

    sizeSelect.onchange = (e) => {
      currentSizeIndex = parseInt(e.target.value);
      currentSize = p.sizes[currentSizeIndex];
      renderPatternHeader();
      updateStartButton();
      // Keep the size in the URL, without adding a step to the history
      history.replaceState(null, "", patternUrl("patternInfo"));
    };
  } else {
    currentSize = {};
    sizeSelector.classList.add("hidden");
  }

  updateStartButton();
}

// Update start button and reset button based on saved progress
function updateStartButton() {
  const startBtn = document.getElementById("start-pattern");
  const resetBtn = document.getElementById("reset-progress");

  flattenPattern();
  if (loadProgress()) {
    startBtn.textContent = `Continue from Step ${currentStepIndex + 1}`;
    resetBtn.classList.remove("hidden");
  } else {
    startBtn.textContent = "Start Project";
    resetBtn.classList.add("hidden");
  }
  updateStepTab();
  // Reset for fresh start check
  currentStepIndex = 0;
  completedSteps.clear();
}

// Reset progress and start fresh
function resetProgress() {
  if (confirm("Are you sure you want to reset this project? Your progress will be lost.")) {
    clearProgress();
    updateStartButton();
  }
}

// Flatten pattern into sequential steps
function flattenPattern() {
  flattenedSteps = [];
  const p = currentPattern;

  // Process sections
  if (p.sections) {
    p.sections.forEach((section) => {
      processInstructions(section.instructions, section.name);
    });
  } else if (p.instructions) {
    processInstructions(p.instructions, null);
  }
}

// Process instructions, handling repeats and variables
function processInstructions(instructions, sectionName) {
  instructions.forEach((instruction) => {
    if (typeof instruction === "string") {
      flattenedSteps.push({
        section: sectionName,
        text: substituteVariables(instruction),
      });
    } else if (instruction.repeat) {
      // Handle repeat blocks
      const times = substituteVariables(instruction.repeat);
      const repeatCount = parseInt(times) || 1;

      for (let i = 1; i <= repeatCount; i++) {
        instruction.steps.forEach((step) => {
          flattenedSteps.push({
            section: sectionName,
            text: substituteVariables(step),
            repeatInfo: { current: i, total: repeatCount },
          });
        });
      }
    }
  });
}

// Substitute variables like {stitches} or expressions like {heelSts - 26}
function substituteVariables(text) {
  if (typeof text !== "string") return String(text);

  // Match {expression} where expression can contain variable names and math operators
  return text.replace(/\{([^}]+)\}/g, (match, expression) => {
    try {
      // Replace all variable names with their values
      const substitutedExpr = expression.replace(/[a-zA-Z_]\w*/g, (varName) => {
        if (currentSize && currentSize[varName] !== undefined) {
          return currentSize[varName];
        }
        return varName; // Keep as-is if not found (might be an error)
      });

      // Check if it's a simple math expression (only numbers, operators, spaces, parentheses)
      if (/^[\d\s+\-*/%().]+$/.test(substitutedExpr)) {
        // Evaluate the math expression
        const result = Function('"use strict"; return (' + substitutedExpr + ")")();
        // Return integer if whole number, otherwise round to 1 decimal
        return Number.isInteger(result) ? result : Math.round(result * 10) / 10;
      }

      // If it's just a single variable that was substituted, return it
      return substitutedExpr.trim();
    } catch (e) {
      console.warn("Failed to evaluate expression:", expression, e);
      return match; // Return original if evaluation fails
    }
  });
}

// Start the pattern
function startPattern() {
  loadSavedState();
  resetStepContainer();
  renderStep();
  showView("step");
}

// Reset step container to original structure
function resetStepContainer() {
  document.getElementById("step-container").innerHTML = `
        <div id="section-name" class="klods-eyebrow klods-eyebrow--accent"></div>
        <div id="step-counter" class="klods-muted"></div>
        <div id="step-content"></div>
    `;
  // Reset next button text (handler is set once in DOMContentLoaded)
  document.getElementById("next-btn").textContent = "Next";
}

// Track if pattern is complete
let patternComplete = false;

// Format text with markdown-style syntax
// inline: for places that only take inline content (the overview's
// buttons), where the -- separator becomes a dot instead of a line
function formatText(text, { inline = false } = {}) {
  const html = escapeHtml(text)
    // Keep stitch names like ch-2 on one line
    .replace(/\b([a-z]+-\d+)\b/gi, '<span class="klods-nowrap">$1</span>')
    // Bold: **text** or __text__
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/__(.+?)__/g, "<strong>$1</strong>")
    // Italic: *text* or _text_
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/_(.+?)_/g, "<em>$1</em>")
    // Line breaks: | or \n
    .replace(/\s*\|\s*/g, "<br>")
    .replace(/\\n/g, "<br>")
    // Horizontal separator: --
    .replace(/\s*--\s*/g, inline ? " · " : '<hr class="step-divider">');

  return html;
}

// Render current step
function renderStep() {
  updateStepTab();

  if (currentStepIndex >= flattenedSteps.length) {
    // Pattern complete
    patternComplete = true;
    document.getElementById("step-container").innerHTML = `
            <div class="complete-message">
                <h2>🎉 Pattern Complete!</h2>
                <p class="klods-muted">Congratulations on finishing your project!</p>
            </div>
        `;
    document.getElementById("next-btn").textContent = "Done";
    return;
  }

  // Coming back from the complete message, which replaced the step's parts
  if (patternComplete) resetStepContainer();
  patternComplete = false;
  const step = flattenedSteps[currentStepIndex];

  // Update section name
  const sectionEl = document.getElementById("section-name");
  sectionEl.textContent = step.section || "";
  sectionEl.style.display = step.section ? "block" : "none";

  // Update counter
  document.getElementById("step-counter").textContent = `Step ${currentStepIndex + 1} of ${flattenedSteps.length}`;

  // Update content with formatting
  let contentHtml = formatText(step.text);
  if (step.repeatInfo) {
    contentHtml += `<div class="repeat-indicator"><span class="klods-badge">rep ${step.repeatInfo.current}/${step.repeatInfo.total}</span></div>`;
  }
  document.getElementById("step-content").innerHTML = contentHtml;

  // Update progress bar
  const progressBar = document.getElementById("progress-bar");
  progressBar.max = flattenedSteps.length;
  progressBar.value = currentStepIndex + 1;

  // Update buttons
  document.getElementById("prev-btn").disabled = currentStepIndex === 0;
  document.getElementById("next-btn").textContent = currentStepIndex === flattenedSteps.length - 1 ? "Finish" : "Next";

  // Save progress
  saveProgress();
}

// Navigation
function nextStep() {
  if (patternComplete) {
    // Handle "Done" button
    clearProgress();
    go("#/");
    return;
  }

  completedSteps.add(currentStepIndex);
  if (currentStepIndex < flattenedSteps.length) {
    currentStepIndex++;
    renderStep();
  }
}

function prevStep() {
  if (currentStepIndex > 0) {
    currentStepIndex--;
    renderStep();
  }
}

// Render overview/checklist
function renderOverview() {
  const container = document.getElementById("overview-list");
  let html = "";
  let currentSection = null;

  flattenedSteps.forEach((step, index) => {
    if (step.section !== currentSection) {
      if (currentSection !== null) {
        html += "</ol></div>";
      }
      currentSection = step.section;
      html += `<div class="overview-section"><h2 class="klods-eyebrow klods-eyebrow--accent">${currentSection || "Instructions"}</h2><ol class="klods-list klods-list--steps">`;
    }

    const isCompleted = completedSteps.has(index);
    const isCurrent = index === currentStepIndex;
    const state = `${isCompleted ? " klods-list__item--done" : ""}${isCurrent ? " klods-list__item--current" : ""}`;
    html += `
            <li class="klods-list__item klods-list__item--link${state}">
                <button type="button" class="klods-list__link" data-index="${index}"${isCurrent ? ' aria-current="step"' : ""}>
                    <span class="klods-list__content">${formatText(step.text, { inline: true })}</span>
                    ${isCompleted ? '<span class="klods-sr-only"> (done)</span>' : ""}
                </button>
            </li>
        `;
  });

  if (currentSection !== null) {
    html += "</ol></div>";
  }

  container.innerHTML = html;

  // Click to jump to step
  container.querySelectorAll(".klods-list__link").forEach((item) => {
    item.addEventListener("click", () => {
      currentStepIndex = parseInt(item.dataset.index);
      saveProgress();
      go(patternUrl("step"));
    });
  });
}

// The pattern's tabs
function goToPatternInfo() {
  renderPatternInfo();
  showView("patternInfo");
}

function goToOverview() {
  loadSavedState();
  renderOverview();
  showView("overview");
  // Straight to where you are
  document.querySelector('#overview-list [aria-current="step"]')?.scrollIntoView({ block: "center" });
}

const VIEW_ACTIONS = {
  patternInfo: goToPatternInfo,
  overview: goToOverview,
  step: startPattern,
};

// Each view has its own URL, so the back button, reloading and bookmarks
// work:
//   #/                            the pattern list
//   #/sample-pattern              About
//   #/sample-pattern/steps        All Steps
//   #/sample-pattern/step?size=1  the step view, for the second size
// Moving between steps doesn't change the URL, so back goes to the last view.
const VIEW_PATHS = { patternInfo: "", overview: "/steps", step: "/step" };

function patternSlug(file) {
  return file.replace(/\.ya?ml$/, "");
}

function patternUrl(viewName, file = currentPatternFile, sizeIndex = currentSizeIndex) {
  const size = sizeIndex > 0 ? `?size=${sizeIndex}` : "";
  return `#/${patternSlug(file)}${VIEW_PATHS[viewName]}${size}`;
}

// Go to a URL, showing its view even if it's the one we're on
function go(url) {
  if (location.hash === url) route();
  else location.hash = url;
}

// Show the view for the URL
async function route() {
  const match = location.hash.match(/^#\/([\w-]+)(\/steps|\/step)?(?:\?size=(\d+))?$/);
  if (!match) {
    document.title = "KnitThis";
    await renderPatternList();
    showView("patternList");
    return;
  }

  const [, slug, path = "", size = "0"] = match;
  const file = PATTERNS.find((p) => patternSlug(p.file) === slug)?.file;
  if (!file) {
    // Not a pattern we have, maybe from an old bookmark
    history.replaceState(null, "", "#/");
    return route();
  }

  const sizeIndex = parseInt(size);
  if (file !== currentPatternFile || sizeIndex !== currentSizeIndex) {
    try {
      await loadPattern(file, sizeIndex);
    } catch (error) {
      console.error("Error loading pattern:", error);
      alert("Failed to load pattern");
      history.replaceState(null, "", "#/");
      return route();
    }
  }

  document.title = `${currentPattern.name} – KnitThis`;
  const viewName = Object.keys(VIEW_PATHS).find((name) => VIEW_PATHS[name] === path);
  // A size the pattern doesn't have falls back to the first one, so say so
  if (currentSizeIndex !== sizeIndex) history.replaceState(null, "", patternUrl(viewName));
  VIEW_ACTIONS[viewName]();
}

// Load pattern index from patterns/index.json
async function loadPatternIndex() {
  try {
    const response = await fetch("patterns/index.json");
    const files = await response.json();
    PATTERNS = files.map((file) => ({ file }));
  } catch (e) {
    console.error("Failed to load pattern index:", e);
    PATTERNS = [];
  }
}

// Initialize app
async function init() {
  await loadPatternIndex();

  document.getElementById("back-to-list").addEventListener("click", () => go("#/"));
  document.querySelectorAll(".pattern-tabs [data-view]").forEach((tab) => {
    tab.addEventListener("click", () => go(patternUrl(tab.dataset.view)));
  });
  document.getElementById("start-pattern").addEventListener("click", () => go(patternUrl("step")));
  document.getElementById("reset-progress").addEventListener("click", resetProgress);
  document.getElementById("next-btn").addEventListener("click", nextStep);
  document.getElementById("prev-btn").addEventListener("click", prevStep);

  window.addEventListener("hashchange", route);
  await route();
}

// Event Listeners
document.addEventListener("DOMContentLoaded", init);
