---
name: web-prototype
description: |
  General-purpose desktop web prototype, delivered as a build-free front-end
  project: an app-shell `index.html` plus feature modules under `src/`, each
  with its own HTML fragment, CSS, and JS. Built from the seed
  `assets/template.html` and the section layouts in `references/layouts.md`.
  Default for any landing / marketing / docs / SaaS page when no more specific
  skill matches.
triggers:
  - "prototype"
  - "mockup"
  - "landing"
  - "single page"
  - "marketing page"
  - "homepage"
od:
  mode: prototype
  platform: desktop
  scenario: design
  preview:
    type: html
    entry: index.html
  design_system:
    requires: true
    sections: [color, typography, layout, components]
---

# Web Prototype Skill

Produce a desktop web prototype as a small front-end project, using the bundled seed and layout library instead of writing CSS from scratch. The seed already encodes good defaults (typography, spacing, accent budget); your job is to compose it and split it into the project layout below. Never deliver the page as one HTML file with every section, style, and script inlined, unless the user explicitly asks for a single file.

The host's "Prototype source layout" section (or `.od-frames/prototype-source-layout.md`) is the authority for the folder structure, the fragment loader, and the module rules. This Skill only says how the seed maps onto it.

## Resource map

```
web-prototype/
  SKILL.md                  you are reading this
  assets/
    template.html           seed: tokens + class system + chrome (READ FIRST)
  references/
    layouts.md              8 paste-ready section skeletons
    checklist.md            P0/P1/P2 self-review
```

## Project layout this Skill produces

```
index.html                      app shell: <head>, stylesheet links, topnav, <main id="content">, pagefoot, one module script
src/
  main.js                       mounts the section modules into <main id="content"> in page order
  core/template.js              fragment loader from the prototype source layout, unchanged
  styles/
    tokens.css                  the seed's :root block, mapped to the active design system
    base.css                    the rest of the seed's class system
  components/                   shared pieces (topnav menu, dialog, pricing toggle) when more than one section uses them
  modules/
    hero/hero.html|.css|.js     one folder per page section or feature, in reading order
    features/...
    cta/...
  data/mock.js                  repeated content (features, stats, log rows, plans) as data
assets/
  images/                       real images saved locally, referenced by relative path
```

## Workflow

### Step 0: Pre-flight (once, before writing anything)

1. **Read `assets/template.html` end-to-end**, at minimum through the `<style>` block. The class inventory at the top of `references/layouts.md` lists every class that must be defined; if one is missing, add it to `src/styles/base.css` (or the section module's own CSS) rather than re-defining it inline on every section.
2. **Read `references/layouts.md`** so you know which section skeletons exist. Do not write a section type that is not covered: pick the closest layout and adapt.
3. **Read the active DESIGN.md** (already injected into your system prompt). Map its colors to the six `:root` variables in the seed; do not introduce new tokens.

### Step 1: Split the seed into the project

- Copy the seed's `:root` block into `src/styles/tokens.css` and replace the six variables with the active design system's tokens.
- Copy the rest of the seed's `<style>` block, unchanged apart from token use, into `src/styles/base.css`.
- Build `index.html` from the seed's document: keep `<head>` metadata (with a real `<title>`), replace the `<style>` block with `<link rel="stylesheet">` tags (tokens, base, then each module stylesheet in page order), keep the topnav and pagefoot chrome with the real brand, leave `<main id="content"></main>` empty, and end with `<script type="module" src="./src/main.js"></script>`.
- Write `src/core/template.js` with the fragment loader from the prototype source layout.

### Step 2: Plan the section list

**Pick layouts before writing copy.** Default rhythms (from `layouts.md`):

| Page kind | Default rhythm |
|---|---|
| Landing | 1 hero, 3 features, 4 stats *or* 5 quote, custom split, 6 cta |
| Marketing / editorial | 1 hero-center, 7 log list, 6 cta |
| Pricing | 1 hero-center, 8 comparison table, 6 cta |
| Docs index | 1 hero-center, 7 log list (sections of docs), 6 cta |

State the chosen list in one sentence to the user *before* writing; they can redirect cheaply now and not after 200 lines of markup.

### Step 3: One module per section

For each chosen layout, create `src/modules/<section-name>/` and put the `<section>` block from `layouts.md` into `<section-name>.html` as a fragment. Section-specific styles go into `<section-name>.css`; behaviour (tabs, toggles, carousels, form handling) goes into `<section-name>.js`, which exports `mount(root, ctx)`, loads its fragment through `loadTemplate(new URL('./<section-name>.html', import.meta.url))`, inserts it, and binds its controls. A purely static section still gets its own `.html` fragment and a minimal `mount`. `src/main.js` imports the modules and mounts them into `<main id="content">` in page order.

Replace bracketed `[REPLACE]` strings with real, specific copy from the user's brief. **No filler**: if a slot is empty, the section is the wrong choice; pick a different layout. Repeated items (feature cells, stats, log rows, plans) come from `src/data/mock.js` and are rendered by cloning a `<template>` from the section's fragment. Treat every `.ph-img` block as layout scaffolding and replace it when the section requires imagery, following the real-first rule below before self-checking.

### Step 4: Self-check

Run through `references/checklist.md` top to bottom. Every P0 item must pass before you move on. P1 items should pass; P2 are bonus.

### Step 5: Deliver

Write the project files. Deliver the entry `index.html` and the modules; do not also write a second root HTML file for the same page. One sentence describing what is there, naming the entry and the modules.

If this run cannot write files (text-only artifact mode), fall back to one `<artifact identifier="kebab-case-slug" type="text/html" title="Human Title">` document and say so in that sentence.

## Hard rules (the seed protects most of these; do not fight it)

- **Single accent, used at most twice per screen.** Eyebrow + primary CTA is the default budget.
- **Display font is serif** (Iowan Old Style / Charter / Georgia in the seed). Sans for body. Mono for numerics, captions, eyebrows.
- **Real imagery, never remote hotlinks.** `.ph-img` is temporary layout scaffolding, not the default final treatment. For a named real-world referent, search/fetch the correct real image and save it under `assets/images/`, referenced by a relative path; never generate, draw, or invent a substitute. For illustrative or atmospheric subjects, prefer suitable fetched real photography and use image generation only as a fallback. If no compliant asset can be acquired, keep an intentional labeled `.ph-img` and disclose the limitation in the delivery sentence.
- **Preserve real-image geometry.** Inspect each acquired image's intrinsic width and height, replace the entire `.ph-img` scaffold with an `<img class="content-img">`, and set matching `width` and `height` attributes. Never copy `.ph-img`, `.wide`, `.portrait`, or `.square` onto a real image. Content images must show the full frame; `object-fit: cover` is only for intentionally croppable decorative fills. The seed's `.content-img` rule bounds unusually tall or wide images to the viewport while keeping the other axis automatic.
- **Mobile reflow already works** via the seed's media query at 920px. Do not break it by adding fixed widths.
- **`data-od-id` on every `<section>`** so comment mode can target it.
- **Relative paths only** (`./src/...`, `./assets/...`); no site-root paths, no bundler, no npm, no build step.
