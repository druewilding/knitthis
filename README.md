# KnitThis

A mobile-optimized web app for following knitting and crochet patterns step-by-step.

## Features

- **Step-by-step guidance** - View one instruction at a time, with its stitch count, tip, photos and abbreviations. The left and right arrow keys go back and forward
- **All steps** - Tick steps off in the full list, or jump to any of them. Ticking one ticks those before it, and unticking one unticks those after it. Repeats are shown once, with a button for each time round
- **Progress tracking** - Ticks are saved on the device, for each pattern and size
- **UK and US terms** - Switch any crochet pattern between them
- **Photos** - One or more for a pattern, or for a step
- **Time** - An estimate for each pattern, and how much is left
- **Filters** - Find patterns by craft, level and time
- **Size support** - Patterns can define multiple sizes with variable substitution
- **Sections** - Organize patterns into logical sections (e.g., "Heel", "Toe")

## Project Structure

```
knitthis/
├── index.html              # Main HTML document
├── css/
│   └── styles.css          # Mobile-first styles
├── js/
│   ├── app.js              # The screens, and what their buttons do
│   ├── pattern.js          # Turns a pattern into steps, and works out times
│   ├── progress.js         # What's saved on the device
│   └── terms.js            # Converts between US and UK crochet terms
├── patterns/
│   ├── index.json          # The patterns to show
│   ├── photos/             # Their photos
│   └── sample-pattern.yaml # Example pattern
├── test/                   # Tests, run with npm test
├── package.json
└── README.md
```

## Getting Started

### Running Locally

```bash
npm install
npm run dev
```

Then open `http://localhost:7584` in your browser.

### Releasing and deploying

The app is pure HTML/CSS/JS with no build step required.

- Run **Release please** by hand (Actions → Release please → Run workflow) to open a pull request with the next version and changelog.
- Merging that pull request makes the release, which **Deploy please** puts on GitHub Pages.
- Run Deploy please by hand to deploy a release again, roll back to an older one, or deploy `main` without a release.

The workflows are shared: https://github.com/druewilding/workflows

## Pattern Format (YAML)

Patterns are defined in YAML files in the `patterns/` directory.

### Basic Example

```yaml
name: Simple Scarf
description: A beginner-friendly garter stitch scarf
notes: Use any worsted weight yarn you like!

materials:
  - Worsted weight yarn, 200 yards
  - US 8 (5mm) needles

gauge:
  stitches: 18
  rows: 24
  unit: 4 inches

abbreviations:
  k: knit
  p: purl
  sts: stitches

instructions:
  - Cast on 30 stitches
  - Knit every row until piece measures 60 inches
  - Bind off all stitches
  - Weave in ends
```

### With Sizes and Sections

```yaml
name: Dishcloth
description: A textured dishcloth in multiple sizes

sizes:
  - name: Small (8")
    stitches: 34
    repeats: 3
  - name: Large (12")
    stitches: 50
    repeats: 5

sections:
  - name: Cast On
    instructions:
      - Cast on {stitches} stitches

  - name: Border
    instructions:
      - repeat: "{repeats}"
        steps:
          - "Row 1: Knit all stitches"
          - "Row 2: Knit 3, purl to last 3, knit 3"

  - name: Bind Off
    instructions:
      - Bind off all stitches
      - Weave in ends
```

### Pattern Schema

| Field           | Type            | Description                                                             |
| --------------- | --------------- | ----------------------------------------------------------------------- |
| `name`          | string          | Pattern title                                                           |
| `designer`      | string          | Who designed it, shown under the title as "by ..."                      |
| `description`   | string          | Short description                                                       |
| `craft`         | string          | `knitting` or `crochet`                                                 |
| `terms`         | string          | The crochet terms the pattern is written in: `us` (the default) or `uk` |
| `hours`         | number or range | How long it takes, like `0.5` or `2-3`                                  |
| `photos`        | list            | Photos, with the cover first (see below)                                |
| `skillLevel`    | string          | `Beginner`, `Easy`, `Intermediate`, `Advanced` or `Expert`              |
| `techniques`    | list            | Techniques used                                                         |
| `notes`         | string          | Tips or notes before starting                                           |
| `materials`     | list            | Required materials                                                      |
| `gauge`         | object          | `{ stitches, rows, unit }`                                              |
| `abbreviations` | object          | Key-value pairs of abbreviations                                        |
| `sizes`         | list            | Size options with variables                                             |
| `sections`      | list            | Named sections with instructions                                        |
| `instructions`  | list            | Simple list (if not using sections)                                     |

### Variables

Use `{variableName}` in instructions to substitute values from the selected size:

```yaml
sizes:
  - name: Small
    stitches: 34

instructions:
  - Cast on {stitches} stitches # Becomes "Cast on 34 stitches"
```

### Repeat Blocks

Repeat a group of steps multiple times:

```yaml
instructions:
  - repeat: 10 # or "{variableName}" for size-dependent repeats
    steps:
      - Knit one row
      - Purl one row
```

Give a repeat a `name` to say what's being made each time, like "Tentacle 3 of 8":

```yaml
- repeat: 8
  name: Tentacle
  steps:
    - ch 4
```

### Photos

Put photos in `patterns/photos/`, then list them for the pattern, for a step, or both. Each needs an `alt`, which describes it for people who can't see it. The `caption` is optional.

```yaml
photos:
  - file: octopus.jpg # The first is the cover
    alt: The finished octopus from the front
  - file: octopus-side.jpg
    alt: The octopus from the side
    caption: From the side

instructions:
  - Make a magic ring
  - text: sc2tog 8 times # A step with photos has its instruction in text
    photos:
      - file: octopus-rnd-5.jpg
        alt: The body after Rnd 5
```

The cover is the pattern's picture in the list of patterns, and on the page you see when you finish. To show a different one when you finish, add a `finishedPhoto`:

```yaml
finishedPhoto:
  file: octopus-in-hand.jpg
  alt: The octopus sitting in a hand
```

### Names, Stitch Counts and Tips

These parts of an instruction get their own place on the screen:

```yaml
- "**Rnd 5**|sc2tog 8 times **[8 sts]** -- *Tip: use invisible decreases*"
```

- `**Rnd 5**|` at the start is the step's name (as is `Row 1:`)
- `**[8 sts]**` at the end is the stitch count
- `-- *...*` at the very end is a tip

### Text Formatting

Instructions support markdown-style formatting for emphasis and layout:

| Syntax     | Result     |
| ---------- | ---------- |
| `**text**` | **Bold**   |
| `*text*`   | _Italic_   |
| `\|`       | Line break |
| `--`       | Line break |

Example with left/right variations:

```yaml
instructions:
  - "**LEFT FOOT:** K to 2 sts before end, m1r, k2 | **RIGHT FOOT:** K2, m1l, k to end"
  - "Bind off all stitches -- *Tip: Use a larger needle for a looser edge*"
```

### Math Expressions

Variables can include simple math:

```yaml
sizes:
  - name: Medium
    totalSts: 40

instructions:
  - "You should have {totalSts / 2} stitches on each needle" # Shows "20 stitches"
  - "Decrease to {totalSts - 6} stitches" # Shows "34 stitches"
```

## Adding New Patterns

1. Create a new `.yaml` file in the `patterns/` directory
2. Add the filename to `patterns/index.json`
3. Your pattern will appear in the app

## License

ISC
