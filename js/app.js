import { buildSteps, formatHours, formatTimeLeft, timeSpan } from "./pattern.js";
import {
  clearProgress,
  loadKit,
  loadProgress,
  loadSettings,
  nextLeft,
  placeAfterTicks,
  resumeAt,
  saveKit,
  saveProgress,
  saveSettings,
} from "./progress.js";
import { convertTerms } from "./terms.js";

const $ = (id) => document.getElementById(id);

// The patterns in patterns/index.json, as { file, slug, pattern }
let patterns = [];

// The slugs of any that couldn't be loaded
const failed = new Set();

// The pattern that's open: its steps, which are ticked (by id) and which one
// you're on. `at` is steps.length once you've finished.
let project = null;

// The view that's showing, from the URL
let view = "home";

// What the reader has picked on the pattern list
let filters = { craft: "", level: "", time: "" };

// The front page's demo, whose ticks aren't saved
const DEMO = [
  { name: "Rnd 2", text: "2 sc in each st around", done: true },
  { name: "Rnd 3", text: "sc in each st around", done: false },
  { name: "Rnd 5", text: "sc2tog 8 times", done: false },
];

const settings = { terms: null, awake: false, ...loadSettings() };

// ---------------------------------------------------------------------------
// Text

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function writtenIn(pattern) {
  return pattern?.terms === "uk" ? "uk" : "us";
}

// The terms to show a crochet pattern in: the reader's choice, or the pattern's own
function shownTerms(pattern) {
  return settings.terms || writtenIn(pattern);
}

// Escape text and, for crochet, put it into the reader's terms
function say(text, pattern = project?.pattern) {
  if (pattern?.craft !== "crochet") return escapeHtml(text);
  return escapeHtml(convertTerms(text ?? "", writtenIn(pattern), shownTerms(pattern)));
}

// The same, for instructions, with **bold** and *italic*
function format(text) {
  return (
    say(text)
      // Keep stitch names like ch-2 on one line
      .replace(/\b([a-z]+-\d+)\b/gi, '<span class="klods-nowrap">$1</span>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
  );
}

// An instruction without its formatting, for screen readers' labels
function plain(step) {
  return say(step.name || step.lines.join(", ")).replace(/\*/g, "");
}

// ---------------------------------------------------------------------------
// Pieces shared by the views

const ICONS = {
  // A hook as you hold it in your right hand, with a curled tip, a thin neck and a thicker handle
  crochet:
    '<g transform="rotate(-45 12 12)" fill="currentColor" stroke-width="0.8"><path d="M11 20V5C11 1.5 12 -1 13.8 -1C16.2 -1 17.6 1.2 17.2 3.6C17 5 16.3 6.3 15.3 7.2C15.3 5.7 14.7 4.7 13.2 4.2V20Z" /><rect x="10.2" y="12.3" width="3.8" height="13.2" rx="1.9" /></g>',
  // Two needles, crossed, with their points at the top
  knitting:
    '<path d="M4.5 19.5L20 4M19.5 19.5L4 4" /><circle cx="4.5" cy="19.5" r="1.6" fill="currentColor" /><circle cx="19.5" cy="19.5" r="1.6" fill="currentColor" />',
  clock: '<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" />',
};

function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${ICONS[name]}</svg>`;
}

const CRAFTS = { knitting: "Knitting", crochet: "Crochet" };

function craftTag(pattern) {
  const label = CRAFTS[pattern.craft];
  return label ? `<span class="craft craft--${pattern.craft}">${icon(pattern.craft)}${label}</span>` : "";
}

function timeTag(pattern) {
  const time = formatHours(pattern.hours);
  return time ? `<span class="time">${icon("clock")}${time}</span>` : "";
}

function progressBar(done, total, label) {
  return `<progress class="klods-progress" value="${done}" max="${total}" aria-label="${escapeHtml(label)}"></progress>`;
}

function termsSwitch(pattern) {
  if (pattern.craft !== "crochet") return "";
  const options = ["us", "uk"].map(
    (terms) => `
      <label class="klods-segmented__option">
        <input class="klods-segmented__input" type="radio" name="terms" value="${terms}" data-change="terms" data-key="terms-${terms}"
          ${shownTerms(pattern) === terms ? "checked" : ""} />${terms.toUpperCase()}
      </label>`
  );
  return `
    <fieldset class="terms">
      <legend class="klods-sr-only">Crochet terms</legend>
      <span class="terms__label" aria-hidden="true">Crochet terms</span>
      <div class="klods-segmented">${options.join("")}</div>
    </fieldset>`;
}

function photoUrl(photo) {
  return `patterns/photos/${encodeURIComponent(photo.file)}`;
}

function gallery(photos) {
  if (!photos?.length) return "";
  const items = photos.map(
    (photo) => `
      <figure class="photo">
        <button type="button" class="photo__button" data-action="photo" data-src="${photoUrl(photo)}"
          data-alt="${escapeHtml(photo.alt)}" data-caption="${say(photo.caption)}">
          <img src="${photoUrl(photo)}" alt="${escapeHtml(photo.alt)}" />
          <span class="klods-sr-only">See it larger</span>
        </button>
        ${photo.caption ? `<figcaption>${say(photo.caption)}</figcaption>` : ""}
      </figure>`
  );
  return `<div class="gallery">${items.join("")}</div>`;
}

// ---------------------------------------------------------------------------
// Projects and their progress

function openProject(entry, sizeIndex) {
  const { file, pattern } = entry;
  const sizes = pattern.sizes || [];
  const index = sizes[sizeIndex] ? sizeIndex : 0;
  const size = sizes[index] || {};
  const { steps, sections } = buildSteps(pattern, size);
  const saved = loadProgress(file, size, steps);
  return {
    ...entry,
    sizes,
    sizeIndex: index,
    size,
    steps,
    sections,
    done: saved?.done || new Set(),
    at: saved?.at ?? 0,
    lastUpdated: saved?.lastUpdated || 0,
    // The earliest step in the last tick, to offer ticking the ones before it
    lastTicked: null,
  };
}

function isDone(index) {
  return project.done.has(project.steps[index].id);
}

function save() {
  saveProgress(project.file, project.size, project.sizeIndex, project.steps, project);
}

function setTicks(indexes, done) {
  indexes.forEach((i) => project.done[done ? "add" : "delete"](project.steps[i].id));
  project.at = placeAfterTicks(project, indexes, done);
  project.lastTicked = done ? Math.min(...indexes) : null;
  save();
}

// Every size of a pattern that's been started
function startedProjects(entry) {
  const sizes = entry.pattern.sizes?.length ? entry.pattern.sizes : [{}];
  return sizes.map((_, index) => openProject(entry, index)).filter((p) => p.done.size > 0);
}

function stepLabel(p) {
  return p.done.size >= p.steps.length ? "Finished" : `Step ${Math.min(p.at + 1, p.steps.length)} of ${p.steps.length}`;
}

// ---------------------------------------------------------------------------
// Front page

function renderHome() {
  const current = patterns
    .flatMap(startedProjects)
    .filter((p) => p.done.size < p.steps.length)
    .sort((a, b) => b.lastUpdated - a.lastUpdated)[0];
  const timeLeft = current && formatTimeLeft(current.pattern.hours, current.done.size, current.steps.length);

  const carryOn = !current
    ? ""
    : `
      <section class="carry-on">
        <div class="carry-on__progress">
          <h2>Carry on with your ${escapeHtml(current.pattern.name)}</h2>
          <p class="quiet">${[stepLabel(current), timeLeft].filter(Boolean).join(" · ")}</p>
          ${progressBar(current.done.size, current.steps.length, "Your progress")}
        </div>
        <a class="klods-button klods-button--primary klods-button--lg" href="${projectUrl(current, "step")}">Continue</a>
      </section>`;

  const tile = (craft, title) => {
    const count = patterns.filter(({ pattern }) => pattern.craft === craft).length;
    return `
      <a class="tile tile--${craft}" href="#/patterns?craft=${craft}">
        ${icon(craft)}
        <span><span class="tile__title">${title}</span>${count} ${craft} ${count === 1 ? "pattern" : "patterns"}</span>
      </a>`;
  };

  const demo = { craft: "crochet", terms: "us" };
  $("home-view").innerHTML = `
    <section class="hero">
      <div class="hero__inner">
        <div class="hero__text">
          <h1>Follow a pattern without losing your place</h1>
          <p>Knitting and crochet patterns, one step at a time. Tick off each step as you make it, and pick up where you left off.</p>
          <a class="klods-button klods-button--primary klods-button--lg" href="#/patterns">Choose a pattern</a>
        </div>
        <img class="hero__image" src="patterns/photos/crochet-octopus-group.jpg" alt="Five fluffy crochet octopuses in mint, pink, blue, lilac and yellow" />
      </div>
    </section>
    <div class="home">
      ${carryOn}
      <section>
        <h2>What are you making with?</h2>
        <div class="tiles">${tile("knitting", "Two needles")}${tile("crochet", "One hook")}</div>
      </section>
      <section class="try">
        <div class="try__points">
          <h2>Try a few rounds</h2>
          <div><h3>Tick as you go</h3><p class="quiet">Your ticks are saved on this device, so you can stop whenever you like.</p></div>
          <div><h3>Read it in your own terms</h3><p class="quiet">Switch any crochet pattern between US and UK terms.</p></div>
          <div><h3>Know what you’re in for</h3><p class="quiet">See the level and roughly how long it takes before you start.</p></div>
        </div>
        <div class="demo">
          ${termsSwitch(demo)}
          ${DEMO.map(
            (row, i) => `
              <label class="demo__row${row.done ? " is-done" : ""}">
                <input type="checkbox" data-change="demo" data-index="${i}" data-key="demo-${i}" ${row.done ? "checked" : ""} />
                <span><strong>${row.name}</strong> ${say(row.text, demo)}</span>
              </label>`
          ).join("")}
        </div>
      </section>
    </div>`;
}

// ---------------------------------------------------------------------------
// Pattern list

const LEVELS = ["Beginner", "Easy", "Intermediate", "Advanced", "Expert"];
const TIMES = { evening: "An evening", weekend: "A weekend", weeks: "A few weeks" };

function filterValues({ pattern }) {
  return { craft: pattern.craft, level: String(pattern.skillLevel ?? "").toLowerCase(), time: timeSpan(pattern.hours) };
}

function filterRow(key, label, options) {
  // Only offer what there are patterns for
  const used = Object.entries(options).filter(([value]) => patterns.some((p) => filterValues(p)[key] === value));
  const buttons = [["", "All"], ...used].map(
    ([value, text]) => `
      <button type="button" class="chip" data-action="filter" data-filter="${key}" data-value="${value}"
        data-key="${key}-${value}" aria-pressed="${filters[key] === value}">${text}</button>`
  );
  return `<div class="filters__row" role="group" aria-label="${label}"><span aria-hidden="true">${label}</span>${buttons.join("")}</div>`;
}

function patternCard(entry) {
  const { pattern } = entry;
  const cover = pattern.photos?.[0];
  const started = startedProjects(entry).map((p) => {
    const size = p.sizes.length > 1 ? `${escapeHtml(p.size.name)}: ` : "";
    const finished = p.done.size >= p.steps.length;
    return `
      <div class="pattern-card__progress">
        <span>${size}${stepLabel(p)}</span>
        ${finished ? "" : `<a class="klods-button klods-button--primary" href="${projectUrl(p, "step")}">Continue<span class="klods-sr-only"> ${escapeHtml(pattern.name)}</span></a>`}
      </div>`;
  });
  return `
    <article class="pattern-card">
      ${
        cover
          ? `<img class="pattern-card__cover" src="${photoUrl(cover)}" alt="${escapeHtml(cover.alt)}" />`
          : `<div class="pattern-card__cover pattern-card__cover--none">${ICONS[pattern.craft] ? icon(pattern.craft) : ""}</div>`
      }
      <div class="facts">${craftTag(pattern)}<strong>${escapeHtml(pattern.skillLevel)}</strong></div>
      <h2><a href="${projectUrl(entry, "about")}">${escapeHtml(pattern.name)}</a></h2>
      <p class="quiet">${escapeHtml(pattern.description)}</p>
      ${timeTag(pattern)}
      ${started.join("")}
    </article>`;
}

function renderPatterns() {
  const shown = patterns.filter((entry) => {
    const values = filterValues(entry);
    return Object.keys(filters).every((key) => !filters[key] || filters[key] === values[key]);
  });
  const filtered = Object.values(filters).some(Boolean);
  const levels = Object.fromEntries(LEVELS.map((level) => [level.toLowerCase(), level]));

  $("patterns-view").innerHTML = `
    <h1>Patterns</h1>
    <section class="filters" aria-label="Filter patterns">
      ${filterRow("craft", "Craft", CRAFTS)}${filterRow("level", "Level", levels)}${filterRow("time", "Time", TIMES)}
    </section>
    <div class="patterns__count">
      <p>${shown.length} ${shown.length === 1 ? "pattern" : "patterns"}</p>
      ${filtered ? '<button type="button" class="klods-button" data-action="clear-filters">Clear filters</button>' : ""}
    </div>
    ${failed.size ? `<p>${failed.size} ${failed.size === 1 ? "pattern" : "patterns"} couldn’t be loaded. ${RETRY}</p>` : ""}
    ${shown.length || !filtered ? "" : "<p>No patterns match those filters yet. Clear them to see them all.</p>"}
    <div class="patterns__grid">${shown.map(patternCard).join("")}</div>`;
}

function patternsUrl() {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  return `#/patterns${query ? `?${query}` : ""}`;
}

// ---------------------------------------------------------------------------
// About

function materialText(material) {
  if (typeof material === "string") return material;
  return `${material.name}${material.amount ? `: ${material.amount}` : ""}${material.type ? ` (${material.type})` : ""}`;
}

function renderAbout() {
  const { file, pattern, sizes, sizeIndex, done } = project;
  const [cover, ...photos] = pattern.photos || [];
  const kit = loadKit(file);
  const section = (title, body) => `<section><h2>${title}</h2>${body}</section>`;

  const size =
    sizes.length > 1
      ? `<div class="klods-field">
          <label class="klods-label" for="size-select">Size</label>
          <div class="klods-select-wrapper">
            <select id="size-select" class="klods-select" data-change="size" data-key="size">
              ${sizes.map((s, i) => `<option value="${i}" ${i === sizeIndex ? "selected" : ""}>${escapeHtml(s.name)}</option>`).join("")}
            </select>
          </div>
        </div>`
      : "";

  const materials = (pattern.materials || []).map(materialText).map(
    (material, i) => `
      <label class="check">
        <input type="checkbox" data-change="kit" data-material="${escapeHtml(material)}" data-key="kit-${i}" ${kit.has(material) ? "checked" : ""} />
        <span>${escapeHtml(material)}</span>
      </label>`
  );

  const abbreviations = Object.entries(pattern.abbreviations || {}).map(
    ([short, meaning]) => `<dt>${say(short)}</dt><dd>${say(meaning)}</dd>`
  );

  $("project-view").innerHTML = `
    ${cover ? `<img class="about__cover" src="${photoUrl(cover)}" alt="${escapeHtml(cover.alt)}" />` : ""}
    <div class="about">
      ${gallery(photos)}
      <div class="about__intro">
        <div class="facts">${craftTag(pattern)}<strong>${escapeHtml(pattern.skillLevel)}</strong>${timeTag(pattern)}</div>
        <p>${escapeHtml(pattern.description)}</p>
      </div>
      ${size}
      ${termsSwitch(pattern)}
      ${materials.length ? section("Gather your things", `<div>${materials.join("")}</div>`) : ""}
      ${pattern.gauge ? section("Gauge", `<p>${escapeHtml(pattern.gauge.stitches)} sts × ${escapeHtml(pattern.gauge.rows)} rows = ${escapeHtml(pattern.gauge.unit || "10cm")}</p>`) : ""}
      ${pattern.notes ? section("Good to know", `<p>${say(pattern.notes)}</p>`) : ""}
      ${pattern.techniques?.length ? section("Techniques you’ll use", `<ul>${pattern.techniques.map((t) => `<li>${say(t)}</li>`).join("")}</ul>`) : ""}
      ${abbreviations.length ? section("Abbreviations", `<dl class="abbreviations">${abbreviations.join("")}</dl>`) : ""}
      ${done.size || project.at > 0 ? '<button type="button" class="klods-button klods-button--ghost klods-button--danger" data-action="reset">Start again from step 1</button>' : ""}
    </div>`;
}

// ---------------------------------------------------------------------------
// All steps

function stepText(step) {
  const name = step.name ? `<strong>${say(step.name)}</strong> ` : "";
  const count = step.count ? ` <strong class="klods-nowrap">[${say(step.count)}]</strong>` : "";
  const tip = step.tip ? ` <span class="quiet">${format(step.tip)}</span>` : "";
  return name + step.lines.map(format).join("<br />") + count + tip;
}

function stepRow(index) {
  const step = project.steps[index];
  const done = isDone(index);
  const current = index === project.at;
  return `
    <li class="step-row${done ? " is-done" : ""}${current ? " is-current" : ""}"${current ? ' aria-current="step"' : ""}>
      <label class="step-row__tick">
        <input type="checkbox" data-change="tick" data-index="${index}" data-key="tick-${index}" ${done ? "checked" : ""}
          aria-label="Done: ${plain(step)}" />
      </label>
      <button type="button" class="step-row__text" data-action="open-step" data-index="${index}" data-key="open-${index}">${stepText(step)}</button>
    </li>`;
}

// A repeat is shown once, with a numbered button to tick for each time round.
// They count up, like a row counter: ticking one ticks those before it, and
// unticking one unticks those after it.
function repeatBlock({ repeat, total, rounds }) {
  const roundDone = rounds.map((round) => round.every(isDone));
  const current = rounds.findIndex((round) => round.includes(project.at));
  // Open a step at the round you're on
  const open = current >= 0 ? current : Math.max(0, roundDone.indexOf(false));
  const chips = rounds.map(
    (round, i) => `
      <button type="button" class="round${i === current ? " is-current" : ""}" data-action="tick-round" data-indexes="${(roundDone[i] ? rounds.slice(i) : rounds.slice(0, i + 1)).flat().join(",")}" data-done="${!roundDone[i]}"
        data-key="round-${round[0]}" aria-pressed="${roundDone[i]}" aria-label="${say(repeat)} ${i + 1} done">${i + 1}</button>`
  );
  return `
    <li class="repeat"${current >= 0 ? ' aria-current="step"' : ""}>
      <strong>Do this ${total} ${total === 1 ? "time" : "times"}, ticking each one off</strong>
      <ol>${rounds[0].map((_, i) => `<li><button type="button" class="repeat__step" data-action="open-step" data-index="${rounds[open][i]}">${stepText(project.steps[rounds[open][i]])}</button></li>`).join("")}</ol>
      <div class="repeat__rounds">${chips.join("")}</div>
    </li>`;
}

function renderSteps() {
  const { steps, sections, done, pattern } = project;
  $("project-view").innerHTML = `
    <div class="steps">
      <div class="steps__progress">
        <div><strong>${done.size} of ${steps.length} done</strong><span class="quiet">${formatTimeLeft(pattern.hours, done.size, steps.length)}</span></div>
        ${progressBar(done.size, steps.length, "Progress")}
      </div>
      ${termsSwitch(pattern)}
      ${sections
        .map(
          ({ name, items, indexes }) => `
            <section>
              <div class="steps__heading">
                <h2>${say(name) || "Instructions"}</h2>
                <span class="quiet">${indexes.filter(isDone).length} of ${indexes.length}</span>
              </div>
              <ol class="steps__list">${items.map((item) => (item.rounds ? repeatBlock(item) : stepRow(item.step))).join("")}</ol>
            </section>`
        )
        .join("")}
    </div>`;
}

// ---------------------------------------------------------------------------
// One step

// Too common to explain on every step
const EVERYDAY = new Set(["st", "sts", "rnd", "rnds", "rep"]);

// The abbreviations a step uses
function stepHelp(step) {
  const text = step.lines.join(" ");
  return Object.entries(project.pattern.abbreviations || {}).filter(([short]) => {
    if (EVERYDAY.has(short.toLowerCase())) return false;
    // A stitch can come straight after a number, like 3dc, and k also covers k2, for "knit 2"
    const number = short.length === 1 ? "\\d*" : "";
    return new RegExp(`(?<![A-Za-z])${short.replace(/[^\w\s-]/g, "\\$&")}${number}\\b`, "i").test(text);
  });
}

function renderFinished() {
  const { pattern, steps, done } = project;
  const cover = pattern.photos?.[0];
  const left = steps.length - done.size;
  return `
    <div class="step">
      <div class="step__content">
        ${cover ? `<img class="step__finished" src="${photoUrl(cover)}" alt="${escapeHtml(cover.alt)}" />` : ""}
        <h2 class="step__done-title">${left ? "You’ve reached the end" : `You made it: ${escapeHtml(pattern.name)}!`}</h2>
        <p>${left ? `${left} ${left === 1 ? "step isn’t" : "steps aren’t"} ticked. Check All steps if you skipped any.` : `All ${steps.length} steps are ticked.`}</p>
      </div>
    </div>`;
}

function renderStep() {
  const { pattern, steps, done, at } = project;
  const step = steps[at];
  if (!step) {
    $("project-view").innerHTML = renderFinished();
    return;
  }

  const place = step.repeat ? `${step.repeat.name} ${step.repeat.current} of ${step.repeat.total}` : step.section;
  const long = step.lines.join(" ").length > 90;
  $("project-view").innerHTML = `
    <div class="step">
      ${termsSwitch(pattern)}
      <div class="step__content">
        <div class="step__where">
          <span>Step ${at + 1} of ${steps.length}${isDone(at) ? ", ticked" : ""}</span>
          <span>${formatTimeLeft(pattern.hours, done.size, steps.length)}</span>
        </div>
        <h2 class="step__name">${[step.name, place]
          .filter(Boolean)
          .map((text) => say(text))
          .join(" · ")}</h2>
        <div class="step__lines${long ? " step__lines--long" : ""}">${step.lines.map((line) => `<p>${format(line)}</p>`).join("")}</div>
        ${step.count ? `<p>You should have <strong class="step__count">${say(step.count)}</strong></p>` : ""}
        ${step.tip ? `<p class="quiet">${format(step.tip)}</p>` : ""}
        ${gallery(step.photos)}
        ${stepHelp(step)
          .map(([short, meaning]) => `<p class="step__help"><strong>${say(short)}</strong> means ${say(meaning)}</p>`)
          .join("")}
      </div>
      ${"wakeLock" in navigator ? `<label class="check"><input type="checkbox" data-change="awake" data-key="awake" ${settings.awake ? "checked" : ""} /><span>Keep my screen on</span></label>` : ""}
    </div>`;
}

function finishStep() {
  const { steps, at } = project;
  if (isDone(at)) {
    // Reading back over a step: go forward one at a time
    project.at = at + 1;
  } else {
    project.done.add(steps[at].id);
    project.at = nextLeft(steps, project.done, at + 1);
  }
  save();
}

// ---------------------------------------------------------------------------
// The buttons at the bottom of a pattern

function renderBar() {
  const { steps, done, at, lastTicked } = project;
  const button = (action, label, primary = true) =>
    `<button type="button" class="klods-button klods-button--lg${primary ? " klods-button--primary" : ""}" data-action="${action}" data-key="${action}">${label}</button>`;

  if (view === "step") {
    const last = done.size === steps.length - 1;
    const forward =
      at >= steps.length
        ? button("all-steps", "See all steps")
        : button("next", isDone(at) ? "Next step" : last ? "Done, finish" : "Done, next step");
    $("project-bar").innerHTML =
      `<div class="project__buttons">${at > 0 ? button("back", "Back", false) : ""}${forward}</div>`;
    return;
  }

  const missed =
    view === "steps" && lastTicked !== null ? steps.slice(0, lastTicked).filter((_, i) => !isDone(i)).length : 0;
  const target = resumeAt(project);
  const next =
    target >= steps.length
      ? "See it finished"
      : `${done.size || target ? "Continue from" : "Start"} step ${target + 1}`;
  $("project-bar").innerHTML = `
    ${
      missed
        ? `<div class="catch-up"><span>${missed} earlier ${missed === 1 ? "step isn’t" : "steps aren’t"} ticked</span>
            <button type="button" class="klods-button" data-action="catch-up">Tick ${missed === 1 ? "it" : "those"} too</button></div>`
        : ""
    }
    <div class="project__buttons">${button("continue", next)}</div>`;
}

function renderProject() {
  const { pattern, sizes, size, steps, at } = project;
  $("project").dataset.craft = pattern.craft || "";
  $("project-title").textContent = pattern.name;
  $("project-size").textContent = sizes.length > 1 ? size.name : "";
  $("step-tab").textContent = at >= steps.length ? "Finished" : `Step ${at + 1}`;
  document.querySelectorAll(".project__tabs [data-view]").forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.href = projectUrl(project, tab.dataset.view);
    tab.classList.toggle("klods-tabs__tab--active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  ({ about: renderAbout, steps: renderSteps, step: renderStep })[view]();
  renderBar();
}

// ---------------------------------------------------------------------------
// Drawing, and responding

const RETRY = '<button type="button" class="klods-button" data-action="retry">Try again</button>';

function renderError() {
  $("error-view").innerHTML = `
    <h1>${patterns.length ? "This pattern couldn’t be loaded" : "The patterns couldn’t be loaded"}</h1>
    <p>Check your connection, then try again. Your ticks are safe on this device.</p>
    <p>${RETRY}</p>`;
}

// Tell screen readers what changed. They only read out changes to an element
// that was already on the page, so this one stays while the screens are redrawn.
function announce() {
  const parts = {
    patterns: "#patterns-view .patterns__count p",
    error: "#error-view h1",
    steps: ".catch-up span",
    step: ".step__where span:first-child, .step__name, .step__lines p, .step__count, .step__done-title",
  }[view];
  const text = parts ? [...document.querySelectorAll(parts)].map((part) => part.textContent).join(". ") : "";
  if ($("announcer").textContent !== text) $("announcer").textContent = text;
}

// Draw the view again, keeping the keyboard where it was
function render() {
  const key = document.activeElement?.dataset?.key;
  if (view === "home") renderHome();
  else if (view === "patterns") renderPatterns();
  else if (view === "error") renderError();
  else renderProject();
  announce();
  if (key) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

const ACTIONS = {
  // A reload also fetches anything else that failed, like the YAML reader
  retry: () => location.reload(),
  filter({ filter, value }) {
    filters[filter] = value;
    history.replaceState(null, "", patternsUrl());
    render();
  },
  "clear-filters"() {
    filters = { craft: "", level: "", time: "" };
    history.replaceState(null, "", patternsUrl());
    render();
  },
  photo({ src, alt, caption }) {
    $("photo-large").src = src;
    $("photo-large").alt = alt;
    $("photo-caption").textContent = caption;
    $("photo-dialog").showModal();
  },
  reset() {
    if (!confirm("Start again? Your ticks for this project will be cleared.")) return;
    clearProgress(project.file, project.size);
    project = openProject(project, project.sizeIndex);
    render();
  },
  "open-step"({ index }) {
    project.at = Number(index);
    save();
    go(projectUrl(project, "step"));
  },
  "tick-round"({ indexes, done }) {
    setTicks(indexes.split(",").map(Number), done === "true");
    render();
  },
  "catch-up"() {
    setTicks([...Array(project.lastTicked).keys()], true);
    render();
  },
  continue() {
    project.at = resumeAt(project);
    go(projectUrl(project, "step"));
  },
  "all-steps": () => go(projectUrl(project, "steps")),
  next() {
    finishStep();
    render();
    window.scrollTo(0, 0);
  },
  back() {
    project.at -= 1;
    save();
    render();
    window.scrollTo(0, 0);
  },
};

const CHANGES = {
  terms(input) {
    settings.terms = input.value;
    saveSettings(settings);
    render();
  },
  awake(input) {
    settings.awake = input.checked;
    saveSettings(settings);
    updateWakeLock();
  },
  demo(input) {
    DEMO[input.dataset.index].done = input.checked;
    render();
  },
  tick(input) {
    setTicks([Number(input.dataset.index)], input.checked);
    render();
  },
  kit(input) {
    const kit = loadKit(project.file);
    kit[input.checked ? "add" : "delete"](input.dataset.material);
    saveKit(project.file, kit);
  },
  size(input) {
    project = openProject(project, Number(input.value));
    // Keep the size in the URL, without adding a step to the history
    history.replaceState(null, "", projectUrl(project, "about"));
    render();
  },
};

// The left and right arrows do the same as Back and Done
// (when the keyboard is on US and UK, up and down still choose between them)
function stepWithArrows(event) {
  const action = { ArrowLeft: "back", ArrowRight: "next" }[event.key];
  if (!action || view !== "step" || $("photo-dialog").open) return;
  // Alt or Cmd with an arrow is the browser's own back and forward, and
  // holding an arrow down shouldn't tick a whole row of steps
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
  // Only when the button is there: there's no Back on the first step
  if (!document.querySelector(`#project-bar [data-action="${action}"]`)) return;

  event.preventDefault();
  ACTIONS[action]();
}

// Keep the screen on while following a step, if asked to
let wakeLock = null;
let askingForWakeLock = false;

function wantsWakeLock() {
  return settings.awake && view === "step" && document.visibilityState === "visible";
}

async function updateWakeLock() {
  if (!wantsWakeLock()) {
    wakeLock?.release();
    wakeLock = null;
    return;
  }
  // Only ever hold one
  if (askingForWakeLock || (wakeLock && !wakeLock.released)) return;

  askingForWakeLock = true;
  try {
    const lock = await navigator.wakeLock?.request("screen");
    // It might not be wanted any more by the time we get it
    if (wantsWakeLock()) wakeLock = lock;
    else lock?.release();
  } catch (error) {
    // Phones refuse this when the battery is low
    console.warn("Couldn't keep the screen on:", error);
  } finally {
    askingForWakeLock = false;
  }
}

// ---------------------------------------------------------------------------
// URLs. Each view has its own, so the back button, reloading and bookmarks work:
//   #/                            the front page
//   #/patterns?craft=crochet      the pattern list, filtered
//   #/sample-pattern              About
//   #/sample-pattern/steps        All steps
//   #/sample-pattern/step?size=1  one step at a time, for the second size
// Moving between steps doesn't change the URL, so back goes to the last view.

const VIEW_PATHS = { about: "", steps: "/steps", step: "/step" };

function projectUrl({ slug, sizeIndex = 0 }, viewName) {
  return `#/${slug}${VIEW_PATHS[viewName]}${sizeIndex > 0 ? `?size=${sizeIndex}` : ""}`;
}

// Go to a URL, showing its view even if it's the one we're on
function go(url) {
  if (location.hash === url) route();
  else location.hash = url;
}

function route() {
  $("photo-dialog").close();
  const wasInProject = view in VIEW_PATHS;
  const [path, search] = location.hash.replace(/^#\/?/, "").split("?");
  const query = new URLSearchParams(search);
  const [slug, tab] = path.split("/");
  const entry = patterns.find((p) => p.slug === slug);

  if (failed.has(slug) || (!patterns.length && failed.size)) {
    // Keep the URL, so trying again opens what was asked for
    view = "error";
  } else if (slug === "patterns") {
    view = "patterns";
    filters = { craft: query.get("craft") || "", level: query.get("level") || "", time: query.get("time") || "" };
  } else if (entry) {
    const sizeIndex = Number(query.get("size")) || 0;
    // Between a pattern's own views, keep the step it's on. Coming from the
    // other screens, open what's saved, which is what their Continue buttons go by.
    if (!wasInProject || project?.slug !== slug || project.sizeIndex !== sizeIndex) {
      project = openProject(entry, sizeIndex);
    }
    project.lastTicked = null;
    view = { steps: "steps", step: "step" }[tab] || "about";
    // A size the pattern doesn't have falls back to the first one, so say so
    if (project.sizeIndex !== sizeIndex) history.replaceState(null, "", projectUrl(project, view));
  } else {
    // The front page, or a pattern we don't have, maybe from an old bookmark
    if (slug) history.replaceState(null, "", "#/");
    view = "home";
  }

  const inProject = view in VIEW_PATHS;
  document.body.dataset.view = view;
  $("home-view").hidden = view !== "home";
  $("patterns-view").hidden = view !== "patterns";
  $("error-view").hidden = view !== "error";
  $("project").hidden = !inProject;
  $("site-header").hidden = inProject;
  $("site-footer").hidden = inProject;
  document.title = inProject
    ? `${project.pattern.name} – KnitThis`
    : view === "patterns"
      ? "Patterns – KnitThis"
      : "KnitThis";

  // Empty the screens that are hidden, so their US and UK buttons don't join
  // the visible ones as one group
  if (view !== "home") $("home-view").replaceChildren();
  if (view !== "patterns") $("patterns-view").replaceChildren();
  if (!inProject) $("project-view").replaceChildren();

  render();
  updateWakeLock();
  window.scrollTo(0, 0);
  // Straight to where you are, if you've started
  if (view === "steps" && project.done.size) {
    document.querySelector('#project-view [aria-current="step"]')?.scrollIntoView({ block: "center" });
  }
}

function slugOf(file) {
  return file.replace(/\.ya?ml$/, "");
}

async function loadPattern(file) {
  try {
    const response = await fetch(`patterns/${file}`);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const pattern = jsyaml.load(await response.text());
    if (!pattern?.name) throw new Error("It has no name");
    // Make sure its steps can be read, for every size
    (pattern.sizes?.length ? pattern.sizes : [{}]).forEach((size) => {
      if (buildSteps(pattern, size).steps.length === 0) throw new Error("It has no steps");
    });
    return { file, slug: slugOf(file), pattern };
  } catch (error) {
    // Leave it out, so one broken pattern doesn't take the others with it
    console.error("Failed to load pattern:", file, error);
    failed.add(slugOf(file));
    return null;
  }
}

async function init() {
  try {
    const response = await fetch("patterns/index.json");
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const files = await response.json();
    patterns = (await Promise.all(files.map(loadPattern))).filter(Boolean);
  } catch (error) {
    console.error("Failed to load the patterns:", error);
    failed.add("index");
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (button) ACTIONS[button.dataset.action](button.dataset);
  });
  document.addEventListener("change", (event) => {
    const input = event.target.closest("[data-change]");
    if (input) CHANGES[input.dataset.change](input);
  });
  document.addEventListener("keydown", stepWithArrows);
  document.addEventListener("visibilitychange", updateWakeLock);
  window.addEventListener("hashchange", route);
  route();
}

init();
