---
name: web-prototype
description: |
  General-purpose desktop web prototype, delivered as a build-free front-end
  project: one complete, standalone HTML file per page, with every section
  written into the page and styles and scripts under `src/`. Built from the
  seed `assets/template.html` and the section layouts in
  `references/layouts.md`. Default for any landing / marketing / docs / SaaS
  page when no more specific skill matches.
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

Produce a desktop web prototype as a small front-end project, using the bundled seed and layout library instead of writing CSS from scratch. The seed already encodes good defaults (typography, spacing, accent budget); your job is to compose it into pages and move its styles into the project layout below. Never deliver the site as one HTML file with every page, style, and script inlined, unless the user explicitly asks for a single file.

The host's "Prototype source layout" section (or `.od-frames/prototype-source-layout.md`) is the authority for the folder structure, the core scripts, and the page rules. This Skill only says how the seed maps onto it. The rule that matters most: only a page gets an HTML file. A section, a component, or a dialog never does; it is written into the page that shows it.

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
index.html                      the page: <head> with stylesheet links, topnav, every section inside <main id="content">, pagefoot, deferred scripts
<page>.html                     further pages (pricing.html, docs.html) only when the site has them; each is a complete document like index.html
src/
  core/                         app.js, store.js, nav.js from the prototype source layout, only when a page has behaviour
  styles/
    tokens.css                  the seed's :root block, mapped to the active design system
    base.css                    the rest of the seed's class system
  components/                   shared behaviour (topnav menu, dialog, pricing toggle): .css and .js only, never .html
  pages/
    index/index.css|.js         section-specific styles and behaviour of index.html
  data/mock.js                  repeated content a script filters or toggles (plans, log rows), when there is any
assets/
  images/                       real images saved locally, referenced by relative path
```

## Workflow

### Step 0: Pre-flight (once, before writing anything)

1. **Read `assets/template.html` end-to-end**, at minimum through the `<style>` block. The class inventory at the top of `references/layouts.md` lists every class that must be defined; if one is missing, add it to `src/styles/base.css` (or the page's own CSS) rather than re-defining it inline on every section.
2. **Read `references/layouts.md`** so you know which section skeletons exist. Do not write a section type that is not covered: pick the closest layout and adapt.
3. **Read the active DESIGN.md** (already injected into your system prompt). Map its colors to the six `:root` variables in the seed; do not introduce new tokens.

### Step 1: Move the seed's styles into the project

- Copy the seed's `:root` block into `src/styles/tokens.css` and replace the six variables with the active design system's tokens.
- Copy the rest of the seed's `<style>` block, unchanged apart from token use, into `src/styles/base.css`.

### Step 2: Plan the pages and their sections

**Pick layouts before writing copy.** Most requests are one page (`index.html`); add a page file only for a screen with its own place in the site's navigation (a separate pricing or docs page), never for a section. Default rhythms (from `layouts.md`):

| Page kind | Default rhythm |
|---|---|
| Landing | 1 hero, 3 features, 4 stats *or* 5 quote, custom split, 6 cta |
| Marketing / editorial | 1 hero-center, 7 log list, 6 cta |
| Pricing | 1 hero-center, 8 comparison table, 6 cta |
| Docs index | 1 hero-center, 7 log list (sections of docs), 6 cta |

State the chosen pages and section list in one sentence to the user *before* writing; they can redirect cheaply now and not after 200 lines of markup.

### Step 3: Write each page as one complete document

Build each page file from the seed's document: keep `<head>` metadata (with a real `<title>`), replace the `<style>` block with `<link rel="stylesheet">` tags (tokens, base, the components it uses, then `src/pages/<page>/<page>.css`), keep the topnav and pagefoot chrome with the real brand and real links between pages (current page marked `aria-current="page"`), and paste the chosen `<section>` blocks from `layouts.md` into `<main id="content">` in reading order. The finished page file opens on its own, fully styled.

Section-specific styles go into `src/pages/<page>/<page>.css`. Behaviour (tabs, toggles, carousels, form handling) goes into `src/pages/<page>/<page>.js`, or into `src/components/<name>/<name>.js` when several pages share it; then end the page with the deferred classic scripts from the prototype source layout (`src/core/app.js` first, the page script last). A purely static page needs no scripts. No section, component, or dialog gets an `.html` file of its own.

Replace bracketed `[REPLACE]` strings with real, specific copy from the user's brief. **No filler**: if a slot is empty, the section is the wrong choice; pick a different layout. Write feature cells, stats, and log rows as static markup in the page. Only content that a script changes (a filtered list, monthly/annual plans) comes from `src/data/mock.js` and is rendered by cloning a `<template>` written in the page. Treat every `.ph-img` block as layout scaffolding and replace it when the section requires imagery, following the real-first rule below before self-checking.

### Step 4: Self-check

Run through `references/checklist.md` top to bottom. Every P0 item must pass before you move on. P1 items should pass; P2 are bonus.

### Step 5: Deliver

Write the project files. Deliver `index.html` and any further page files; do not also write a second HTML file for the same page or an HTML file for a section. One sentence describing what is there, naming the pages.

If this run cannot write files (text-only artifact mode), fall back to one `<artifact identifier="kebab-case-slug" type="text/html" title="Human Title">` document and say so in that sentence.

## Hard rules (the seed protects most of these; do not fight it)

- **Single accent, used at most twice per screen.** Eyebrow + primary CTA is the default budget.
- **Display font is serif** (Iowan Old Style / Charter / Georgia in the seed). Sans for body. Mono for numerics, captions, eyebrows.
- **Real imagery, never remote hotlinks.** `.ph-img` is temporary layout scaffolding, not the default final treatment. For a named real-world referent, search/fetch the correct real image and save it under `assets/images/`, referenced by a relative path; never generate, draw, or invent a substitute. For illustrative or atmospheric subjects, prefer suitable fetched real photography and use image generation only as a fallback. If no compliant asset can be acquired, keep an intentional labeled `.ph-img` and disclose the limitation in the delivery sentence.
- **Preserve real-image geometry.** Inspect each acquired image's intrinsic width and height, replace the entire `.ph-img` scaffold with an `<img class="content-img">`, and set matching `width` and `height` attributes. Never copy `.ph-img`, `.wide`, `.portrait`, or `.square` onto a real image. Content images must show the full frame; `object-fit: cover` is only for intentionally croppable decorative fills. The seed's `.content-img` rule bounds unusually tall or wide images to the viewport while keeping the other axis automatic.
- **Mobile reflow already works** via the seed's media query at 920px. Do not break it by adding fixed widths.
- **`data-od-id` on every `<section>`** so comment mode can target it.
- **Relative paths only** (`./src/...`, `./assets/...`, `pricing.html`); no site-root paths, no ES modules, no bundler, no npm, no build step.
