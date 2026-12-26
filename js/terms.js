// Converts crochet instructions between US and UK terms. The same words mean
// different stitches in each (a US double crochet is a UK treble), so every
// word is swapped in one pass: swapping one stitch at a time would turn
// sc into dc and then that dc into tr.

const US_TO_UK = {
  "half double crochet": "half treble crochet",
  "single crochet": "double crochet",
  "double crochet": "treble crochet",
  "treble crochet": "double treble crochet",
  "double treble crochet": "triple treble crochet",
  hdc: "htr",
  sc: "dc",
  dc: "tr",
  tr: "dtr",
  dtr: "trtr",
};
const UK_TO_US = Object.fromEntries(Object.entries(US_TO_UK).map(([us, uk]) => [uk, us]));

function converter(words) {
  // Longest first, so "half double crochet" isn't read as "double crochet".
  // The number and "tog" are for decreases, like sc2tog. A stitch can come
  // straight after a number, like 3dc, but not after another letter.
  const names = Object.keys(words).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(?<![A-Za-z])(${names.join("|")})(\\d+tog)?(s?)\\b`, "gi");

  return (text) =>
    String(text).replace(pattern, (match, name, decrease = "", plural) => {
      const word = words[name.toLowerCase()];
      const capital = name[0] !== name[0].toLowerCase();
      return (capital ? word[0].toUpperCase() + word.slice(1) : word) + decrease + plural;
    });
}

const usToUk = converter(US_TO_UK);
const ukToUs = converter(UK_TO_US);

export function convertTerms(text, from, to) {
  if (from === to) return String(text);
  return to === "uk" ? usToUk(text) : ukToUs(text);
}
