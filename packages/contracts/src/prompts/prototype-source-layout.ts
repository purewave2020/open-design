/**
 * Prototype source layout: how a NEW prototype is laid out on disk.
 *
 * A prototype is delivered as a small, build-free front-end project: an
 * app-shell `index.html` plus feature modules under `src/`, where every
 * functional module owns its own HTML fragment, stylesheet, and ES module.
 *
 * This file is the single source for that convention. Every prompt path
 * consumes the same directive (legacy daemon prompts, the API/BYOK mirror, and
 * OD Next through its stable request context and the staged
 * `.od-frames/prototype-source-layout.md`), and the web workspace uses
 * {@link isPrototypeHtmlFragmentPath} so a module fragment is never opened as
 * if it were a standalone page. See `docs/prompt-composition.md`.
 */

/** Bump when the directive text or the fragment-path rule changes. */
export const PROTOTYPE_SOURCE_LAYOUT_VERSION = '1.0.0' as const;

/** File name the OD Next host stages under `.od-frames/` for on-demand reads. */
export const PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE = 'prototype-source-layout.md' as const;

/**
 * Directories whose `.html` files are fragments loaded by an entry page at
 * runtime, never pages of their own.
 */
export const PROTOTYPE_HTML_FRAGMENT_DIRS = ['src/modules', 'src/components'] as const;

const FRAGMENT_PATH = /(?:^|\/)src\/(?:modules|components)\/(?:[^/]+\/)*[^/]+\.html?$/i;

/**
 * True when a project-relative path names a prototype HTML fragment
 * (`src/modules/<name>/<name>.html`, `src/components/<name>/<name>.html`, at
 * any nesting below the project root). Such files have no standalone preview:
 * the entry page fetches and mounts them.
 */
export function isPrototypeHtmlFragmentPath(filePath: string | null | undefined): boolean {
  if (typeof filePath !== 'string' || filePath.length === 0) return false;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  return FRAGMENT_PATH.test(normalized);
}

/**
 * Whether a design-mode run on this project builds prototypes with the source
 * layout. Prototype and free-form (`other`) projects do; an `intent` names a
 * different pipeline (live artifact, website recreation, WebGL, marketing,
 * document) that keeps its own output contract, and decks, templates, brand
 * kits, and media keep theirs. Callers add their own execution-profile gate:
 * a run that cannot write files cannot deliver a multi-file project.
 */
export function prototypeSourceLayoutApplies(input: {
  metadata?: { kind?: string | null; intent?: string | null } | null | undefined;
  skillMode?: string | null | undefined;
}): boolean {
  const metadata = input.metadata ?? null;
  if (metadata) {
    if (metadata.intent) return false;
    return metadata.kind === 'prototype' || metadata.kind === 'other';
  }
  return !input.skillMode || input.skillMode === 'prototype';
}

const FENCE = '```';

/** Canonical fragment loader the directive asks the Build to copy verbatim. */
export const PROTOTYPE_TEMPLATE_LOADER_SOURCE = `const cache = new Map();

/**
 * Fetch an HTML fragment once and return a fresh copy of its nodes.
 * Pass a URL resolved from the calling module:
 *   loadTemplate(new URL('./cart.html', import.meta.url))
 */
export async function loadTemplate(url) {
  const href = String(url);
  if (!cache.has(href)) {
    cache.set(href, fetch(href)
      .then((response) => {
        if (!response.ok) throw new Error(\`Template \${href} failed to load (\${response.status})\`);
        return response.text();
      })
      .catch((error) => {
        cache.delete(href);
        throw error;
      }));
  }
  const template = document.createElement('template');
  template.innerHTML = await cache.get(href);
  return template.content.cloneNode(true);
}
`;

const MODULE_SKELETON_SOURCE = `import { loadTemplate } from '../../core/template.js';

export async function mount(root, ctx) {
  root.replaceChildren(await loadTemplate(new URL('./cart.html', import.meta.url)));
  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    if (!action) return;
    // handle action.dataset.action with ctx.store / ctx.router
  });
}
`;

/**
 * The host directive for prototype source layout. Prompt text, consumed
 * verbatim by every prompt path; keep it free of maintenance notes.
 */
export function renderPrototypeSourceLayoutDirective(): string {
  return `## Prototype source layout (front-end project structure)

A new prototype is a small front-end project, not one HTML file. Never put the whole product into \`index.html\`: markup, styles, and behaviour are split by functional module so each feature can be read and edited on its own. For prototypes this overrides any general "single self-contained HTML file" or "inline CSS/JS by default" guidance. It does not apply to decks, documents, media files, live artifacts, website recreations, or WebGL pieces, and an explicit user request for a single file still wins.

Directory structure (create only the folders the product needs; folder and file names are kebab-case):

${FENCE}text
index.html                      app shell and the entry page
src/
  main.js                       boot: import modules, mount the shell, render the first view
  core/
    router.js                   view switching driven by local state
    store.js                    shared in-memory state with subscribe/notify
    template.js                 fragment loader (copy the code below)
  styles/
    tokens.css                  design tokens on :root
    base.css                    reset, typography, element defaults
    layout.css                  host layout primitives, verbatim, when provided
  components/                   UI reused by several modules
    <name>/<name>.html          markup fragment
    <name>/<name>.css           styles scoped to .c-<name>
    <name>/<name>.js            render and bind helpers
  modules/                      one folder per functional module or screen
    <name>/<name>.html          markup fragment
    <name>/<name>.css           styles scoped to .m-<name>
    <name>/<name>.js            export async function mount(root, ctx)
  data/
    mock.js                     sample data as ES module exports
assets/
  images/  icons/  fonts/       local media, referenced by relative paths
${FENCE}

Rules:

1. \`index.html\` is the app shell only: \`<head>\` metadata, \`<link rel="stylesheet">\` tags in cascade order (tokens, base, layout, components, modules), the persistent frame (app chrome, navigation, or a handheld shell), empty mount points such as \`<main id="app"></main>\`, and one \`<script type="module" src="./src/main.js"></script>\`. No feature markup and no inline \`<style>\` or \`<script>\` blocks for product code.
2. Split HTML by functional module as well. Every module (home, list, detail, cart, profile, settings, a feature's own dialogs, ...) gets a folder under \`src/modules/\` with its own \`.html\`, \`.css\`, and \`.js\`. A module's markup lives in its fragment file, never in \`index.html\` and never as an HTML string inside JavaScript. When a module has several sub-views, give each its own fragment beside it (\`cart/cart-empty.html\`). Fragments are plain markup: no \`<!doctype>\`, \`<html>\`, \`<head>\`, \`<body>\`, \`<link>\`, \`<style>\`, or \`<script>\`.
3. Pieces used by more than one module live in \`src/components/<name>/\` with the same three files. Routing, shared state, and the loader live in \`src/core/\`; sample data lives in \`src/data/\`.
4. Load fragments only through \`src/core/template.js\`, resolving each path from the module that owns it with \`new URL('./<file>.html', import.meta.url)\`. Insert the returned nodes, then bind events on them or delegate from the module root; a control rendered later must still work. Data-driven repeats (list rows, cards) clone a fragment or a \`<template>\` element from the module's fragment and fill it with \`textContent\` and attributes.
5. Native ES modules with relative imports (\`./\`, \`../\`) only. No bundler, no \`package.json\`, no npm install, no build step, no TypeScript or JSX that needs compiling. Every asset URL is relative; never use site-root paths such as \`/src/main.js\` or \`/assets/logo.png\`.
6. Scope module CSS under the module root class (\`.m-cart ...\`) and component CSS under \`.c-<name>\`; design tokens are the only global custom properties.
7. Keep files focused and real: no empty placeholder files, no dead modules. Name modules after what they do for the user.
8. When editing an existing prototype, keep its current structure unless the user asks to restructure it; new modules you add follow this layout.
9. Several platform targets get one entry page each at the project root (for example \`mobile.html\` and \`desktop.html\`), each with its own shell, sharing \`src/\`.

Fragment loader, copied into \`src/core/template.js\` unchanged:

${FENCE}js
${PROTOTYPE_TEMPLATE_LOADER_SOURCE}${FENCE}

Module skeleton (\`src/modules/cart/cart.js\`):

${FENCE}js
${MODULE_SKELETON_SOURCE}${FENCE}`;
}
