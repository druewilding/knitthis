// Turns a pattern's YAML into the steps to follow. Nothing here touches the page.

// Substitute variables like {stitches} or expressions like {heelSts - 26}
export function substituteVariables(text, size = {}) {
  return String(text).replace(/\{([^}]+)\}/g, (match, expression) => {
    try {
      const substituted = expression.replace(/[a-zA-Z_]\w*/g, (name) => size[name] ?? name);

      // Only evaluate simple maths (numbers, operators, spaces, parentheses)
      if (/^[\d\s+\-*/%().]+$/.test(substituted)) {
        const result = Function('"use strict"; return (' + substituted + ")")();
        return Number.isInteger(result) ? result : Math.round(result * 10) / 10;
      }
      return substituted.trim();
    } catch (error) {
      console.warn("Failed to evaluate expression:", expression, error);
      return match;
    }
  });
}

// Pull an instruction apart, so each part can have its own place on the screen:
//   "**Rnd 5**|sc2tog 8 times **[8 sts]** -- *Tip: ...*"
// has a name, one line, a stitch count and a tip.
export function parseInstruction(text) {
  let rest = text.trim();
  let name = "";
  let count = "";
  let tip = "";

  const tipMatch = rest.match(/^(.*?)\s*(?:--|\|)\s*\*([^*]+)\*$/s);
  if (tipMatch) [, rest, tip] = tipMatch;

  const countMatch = rest.match(/^(.*?)\s*\*\*\[([^\]]+)\]\*\*$/s);
  if (countMatch) [, rest, count] = countMatch;

  const nameMatch =
    rest.match(/^\*\*([^*]+)\*\*\s*\|\s*(.+)$/s) || rest.match(/^((?:Row|Rnd|Round) \d+[^:|]*):\s*(.+)$/s);
  if (nameMatch) [, name, rest] = nameMatch;

  const lines = rest
    .split(/\s*(?:\||\\n|--)\s*/)
    .map((line) => line.trim())
    .filter(Boolean);
  return { name, lines, count, tip };
}

// A short, stable name for a step
function hash(text) {
  let value = 5381;
  for (let i = 0; i < text.length; i++) value = ((value * 33) ^ text.charCodeAt(i)) >>> 0;
  return value.toString(36);
}

// Build the steps for a size. `steps` is every step in order, with repeats
// written out. `sections` is the same steps grouped for the All Steps list,
// where a repeat is one item however many times it's worked.
export function buildSteps(pattern, size = {}) {
  const steps = [];
  const seen = {};

  function addStep(section, instruction, repeat = null) {
    const { text, photos = [] } = typeof instruction === "object" ? instruction : { text: instruction };
    // The id comes from the instruction as it's written, not its position, so
    // ticks stay on the right steps when the pattern is edited
    const source = `${section}|${text}|${repeat?.current ?? ""}`;
    seen[source] = (seen[source] || 0) + 1;
    steps.push({
      id: hash(`${source}|${seen[source]}`),
      section,
      repeat,
      photos,
      ...parseInstruction(substituteVariables(text, size)),
    });
    return steps.length - 1;
  }

  const source = pattern.sections || [{ name: "", instructions: pattern.instructions || [] }];
  const sections = source.map(({ name = "", instructions = [] }) => {
    const first = steps.length;
    const items = instructions.map((instruction) => {
      // Check the type first, as every string has a repeat method
      if (typeof instruction !== "object" || !instruction.repeat) return { step: addStep(name, instruction) };

      const total = parseInt(substituteVariables(instruction.repeat, size)) || 1;
      const label = instruction.name || "Repeat";
      const rounds = Array.from({ length: total }, (_, i) =>
        instruction.steps.map((step) => addStep(name, step, { name: label, current: i + 1, total }))
      );
      return { repeat: label, total, rounds };
    });
    return { name, items, indexes: steps.slice(first).map((_, i) => first + i) };
  });

  return { steps, sections };
}

// Hours can be a number (0.5) or a range ("2-3")
export function parseHours(hours) {
  const numbers = String(hours ?? "")
    .split(/[-–]/)
    .map(Number.parseFloat)
    .filter((n) => n > 0);
  if (numbers.length === 0) return null;
  return { min: numbers[0], max: numbers[numbers.length - 1] };
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function formatHours(hours) {
  const range = parseHours(hours);
  if (!range) return "";
  if (range.max < 1) return `About ${plural(Math.round(range.max * 60), "minute")}`;
  if (range.min === range.max) return `About ${plural(range.max, "hour")}`;
  return `About ${range.min}–${range.max} hours`;
}

export function formatTimeLeft(hours, done, total) {
  if (total > 0 && done >= total) return "All done";
  const range = parseHours(hours);
  if (!range) return "";

  const minutes = ((range.min + range.max) / 2) * 60 * ((total - done) / total);
  if (minutes < 50) return `About ${Math.max(5, Math.round(minutes / 5) * 5)} min left`;
  const halves = Math.round(minutes / 30);
  const text = halves < 20 && halves % 2 ? `${(halves - 1) / 2}½` : String(Math.round(halves / 2));
  return `About ${text} ${text === "1" ? "hour" : "hours"} left`;
}

// How long a project is, for the filters
export function timeSpan(hours) {
  const range = parseHours(hours);
  if (!range) return "";
  if (range.max <= 4) return "evening";
  return range.max <= 15 ? "weekend" : "weeks";
}
