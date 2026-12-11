/**
 * Prototype source layout: how a NEW prototype is laid out on disk.
 *
 * A prototype is delivered as a small, build-free, multi-page front-end
 * project. Only a page gets an HTML file, and every page file is a complete
 * document that opens and works on its own, in the preview or straight from
 * disk. Components, page sections, dialogs, and other pieces that cannot stand
 * alone never get an HTML file: their markup lives in the page that shows
 * them, and their styles and behaviour live under `src/` as CSS and classic
 * scripts.
 *
 * This file is the single source for that convention. Every prompt path
 * consumes the same directive (legacy daemon prompts, the API/BYOK mirror, and
 * OD Next through its stable request context and the staged
 * `.od-frames/prototype-source-layout.md`). See `docs/prompt-composition.md`.
 *
 * Layout 1.x split every module and component into an HTML fragment under
 * `src/modules/` or `src/components/` that an app shell fetched at runtime.
 * Projects built that way still exist, so the web workspace keeps using
 * {@link isPrototypeHtmlFragmentPath} to never open such a fragment as if it
 * were a page.
 */

/** Bump when the directive text or the fragment-path rule changes. */
export const PROTOTYPE_SOURCE_LAYOUT_VERSION = '2.0.0' as const;

/** File name the OD Next host stages under `.od-frames/` for on-demand reads. */
export const PROTOTYPE_SOURCE_LAYOUT_RESOURCE_FILE = 'prototype-source-layout.md' as const;

/**
 * Directories whose `.html` files are fragments loaded by an app shell at
 * runtime (layout 1.x), never pages of their own. The current layout writes
 * no HTML there; the rule stays for projects built with the old layout.
 */
export const PROTOTYPE_HTML_FRAGMENT_DIRS = ['src/modules', 'src/components'] as const;

const FRAGMENT_PATH = /(?:^|\/)src\/(?:modules|components)\/(?:[^/]+\/)*[^/]+\.html?$/i;

/**
 * True when a project-relative path names a layout 1.x prototype HTML
 * fragment (`src/modules/<name>/<name>.html`, `src/components/<name>/<name>.html`,
 * at any nesting below the project root). Such files have no standalone
 * preview: the app shell fetches and mounts them.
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

/** `src/core/app.js`: the one global namespace, the first script on every page. */
export const PROTOTYPE_APP_NAMESPACE_SOURCE = `window.App = window.App || { core: {}, components: {}, pages: {}, data: {} };
`;

/** `src/core/store.js`: state shared across pages, with an in-memory fallback. */
export const PROTOTYPE_STORE_SOURCE = `(function () {
  // Name the key after the product so prototypes served from one origin keep separate state.
  const STORAGE_KEY = 'prototype:state';
  const listeners = new Set();
  let state = {};
  try {
    state = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch (error) {
    state = {};
  }

  function get(key, fallback) {
    return Object.prototype.hasOwnProperty.call(state, key) ? state[key] : fallback;
  }

  function set(key, value) {
    state = { ...state, [key]: value };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Storage is unavailable (sandboxed preview): keep the in-memory copy.
    }
    listeners.forEach((listener) => listener(state));
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  App.core.store = { get, set, subscribe };
})();
`;

/** `src/core/nav.js`: scripted page changes that behave like a link click. */
export const PROTOTYPE_NAV_SOURCE = `(function () {
  // Change pages the way a link click does, so the preview host can follow it.
  function go(href) {
    const link = document.createElement('a');
    link.href = href;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
  }

  App.core.nav = { go };
})();
`;

const PAGE_SKELETON_SOURCE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Cart · Product name</title>
    <link rel="stylesheet" href="./src/styles/tokens.css" />
    <link rel="stylesheet" href="./src/styles/base.css" />
    <link rel="stylesheet" href="./src/styles/layout.css" />
    <link rel="stylesheet" href="./src/components/tab-bar/tab-bar.css" />
    <link rel="stylesheet" href="./src/pages/cart/cart.css" />
  </head>
  <body class="p-cart">
    <header class="p-cart__header">
      <h1>Cart</h1>
    </header>
    <main class="p-cart__main">
      <ul class="p-cart__list" data-role="list"></ul>
      <p class="p-cart__empty" data-role="empty" hidden>Your cart is empty.</p>
      <button class="p-cart__checkout" type="button" data-action="checkout">Check out</button>
    </main>
    <template id="cart-item-template">
      <li class="p-cart__item">
        <span class="p-cart__item-name" data-field="name"></span>
        <span class="p-cart__item-price" data-field="price"></span>
      </li>
    </template>
    <nav class="c-tab-bar" aria-label="Main">
      <a class="c-tab-bar__item" href="index.html">Home</a>
      <a class="c-tab-bar__item" href="cart.html" aria-current="page">Cart</a>
    </nav>
    <script src="./src/core/app.js" defer></script>
    <script src="./src/core/store.js" defer></script>
    <script src="./src/core/nav.js" defer></script>
    <script src="./src/data/mock.js" defer></script>
    <script src="./src/components/tab-bar/tab-bar.js" defer></script>
    <script src="./src/pages/cart/cart.js" defer></script>
  </body>
</html>
`;

const PAGE_SCRIPT_SKELETON_SOURCE = `(function () {
  const { store, nav } = App.core;
  const root = document.querySelector('.p-cart');
  const list = root.querySelector('[data-role="list"]');
  const empty = root.querySelector('[data-role="empty"]');
  const itemTemplate = document.getElementById('cart-item-template');

  function render() {
    const items = store.get('cart', App.data.cartItems);
    list.replaceChildren(...items.map((item) => {
      const row = itemTemplate.content.firstElementChild.cloneNode(true);
      row.dataset.id = item.id;
      row.querySelector('[data-field="name"]').textContent = item.name;
      row.querySelector('[data-field="price"]').textContent = item.price;
      return row;
    }));
    empty.hidden = items.length > 0;
  }

  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    if (!action) return;
    if (action.dataset.action === 'checkout') nav.go('checkout.html');
  });

  store.subscribe(render);
  render();
})();
`;

/**
 * The host directive for prototype source layout. Prompt text, consumed
 * verbatim by every prompt path; keep it free of maintenance notes.
 */
export function renderPrototypeSourceLayoutDirective(): string {
  return `## Prototype source layout (one HTML file per page)

A new prototype is a small multi-page front-end project. Only a page gets an HTML file, and every page file is a complete document that shows its page fully styled and working when it is opened on its own, in the preview or straight from disk. Controls, components, page sections, dialogs, and other pieces that cannot stand alone never get an HTML file of their own. Never put the whole product into \`index.html\`, and never inline product CSS or JavaScript into a page. For prototypes this overrides any general "single self-contained HTML file" or "inline CSS/JS by default" guidance. It does not apply to decks, documents, media files, live artifacts, website recreations, or WebGL pieces, and an explicit user request for a single file still wins.

Directory structure (create only what the product needs; file and folder names are kebab-case):

${FENCE}text
index.html                      the first page: home, or the entry screen of the main flow
<page>.html                     one complete HTML document per further page (detail.html, cart.html, ...)
src/
  core/
    app.js                      the App namespace; the first script on every page
    store.js                    state shared across pages (copy the code below)
    nav.js                      scripted page changes (copy the code below)
  styles/
    tokens.css                  design tokens on :root
    base.css                    reset, typography, element defaults
    layout.css                  host layout primitives, verbatim, when provided
  components/                   UI used on several pages: CSS and JS only, never HTML
    <name>/<name>.css           styles scoped to .c-<name>
    <name>/<name>.js            behaviour and fill helpers, registered on App.components
  pages/                        one folder per page file: CSS and JS only, the markup is in <page>.html
    <page>/<page>.css           styles scoped to .p-<page>
    <page>/<page>.js            the page's behaviour
  data/
    mock.js                     sample data on App.data
assets/
  images/  icons/  fonts/       local media, referenced by relative paths
${FENCE}

Rules:

1. A page is a screen with its own place in the product's navigation: home, list, detail, cart, checkout, profile, settings, login. A single-scroll landing page is one page, however many sections it has. Sections, cards, list rows, chips, avatars, navigation bars, tab bars, dialogs, drawers, sheets, toasts, tabs, wizard steps, and empty, loading, or error states belong inside the page that shows them and never become \`.html\` files.
2. Every page file is a complete document: \`<!doctype html>\`; a \`<head>\` with metadata, a real \`<title>\`, and \`<link rel="stylesheet">\` tags in cascade order (tokens, base, layout, the components it uses, its own page stylesheet); a \`<body class="p-<page>">\` holding the page's entire markup, including its persistent chrome (top bar, sidebar, tab bar, or handset shell), its dialogs, and its \`<template>\` elements; then \`<script defer>\` tags in dependency order: \`src/core/app.js\`, \`src/core/store.js\`, \`src/core/nav.js\`, \`src/data/mock.js\`, the components it uses, and its own page script last. A page's folder under \`src/pages/\` takes the page file's name (\`index.html\` uses \`src/pages/index/\` and \`.p-index\`). No inline \`<style>\` or \`<script>\` blocks for product code.
3. Write static markup in the page's HTML. Never generate it from JavaScript, never hold it as an HTML string in JavaScript, and never fetch it at runtime. Chrome shared by several pages (navigation bars, tab bars, sidebars, footers) is written into each page that shows it, with the current item marked \`aria-current="page"\`. Repeated, data-driven items (list rows, cards, chips) clone a \`<template>\` in the page's markup and fill it with \`textContent\` and attributes; a page that repeats a shared component's item carries that component's \`<template>\` itself.
4. A component is \`src/components/<name>/<name>.css\` plus \`<name>.js\` and nothing else. Its script binds behaviour to markup already on the page or fills a \`<template>\` the page provides. Page-only styles and behaviour live in \`src/pages/<page>/\`.
5. Scripts are classic deferred scripts, not ES modules, so a page also works when it is opened from disk: no \`type="module"\`, no \`import\` or \`export\`, no \`fetch()\` of project files. \`src/core/app.js\` creates the one global namespace; every other file wraps its code in an IIFE, reads what it needs from \`App\`, and registers what it shares on \`App.core\`, \`App.components\`, or \`App.data\`. No bundler, no \`package.json\`, no npm install, no build step, no TypeScript or JSX that needs compiling.
6. Move between pages with real links (\`<a href="cart.html">\`). After a scripted action such as a successful login or submit, call \`App.core.nav.go('index.html')\`; never assign \`location\` or \`location.hash\`. Inside one page, tabs, steps, filters, and sub-views switch from local state with \`hidden\`, not by changing pages.
7. Every page shows meaningful content on its own, whichever page is opened first: read optional parameters from \`location.search\` (\`detail.html?id=3\`) and fall back to a sensible default, such as the first record, when they are missing. Read shared data with \`App.core.store.get(key, App.data.<default>)\` and write changes with \`App.core.store.set\`.
8. Scope page CSS under the page's body class (\`.p-cart ...\`) and component CSS under \`.c-<name>\`; design tokens are the only global custom properties. Every URL is relative (\`./src/...\`, \`./assets/...\`, \`cart.html\`); never use site-root paths such as \`/src/core/app.js\` or \`/assets/logo.png\`.
9. Keep files focused and real: no empty placeholder files, no dead pages, no unused components. Name pages after what they do for the user.
10. When editing an existing prototype, keep its current structure unless the user asks to restructure it; pages you add follow this layout.
11. Several platform targets get one folder of pages each at the project root (for example \`mobile/index.html\` and \`desktop/index.html\`), each page with its own chrome, sharing \`src/\` and \`assets/\` through \`../\` paths.

\`src/core/app.js\`, copied unchanged:

${FENCE}js
${PROTOTYPE_APP_NAMESPACE_SOURCE}${FENCE}

\`src/core/store.js\`, copied unchanged apart from \`STORAGE_KEY\`, which takes the product's slug:

${FENCE}js
${PROTOTYPE_STORE_SOURCE}${FENCE}

\`src/core/nav.js\`, copied unchanged:

${FENCE}js
${PROTOTYPE_NAV_SOURCE}${FENCE}

Page skeleton (\`cart.html\`):

${FENCE}html
${PAGE_SKELETON_SOURCE}${FENCE}

Page script skeleton (\`src/pages/cart/cart.js\`):

${FENCE}js
${PAGE_SCRIPT_SKELETON_SOURCE}${FENCE}`;
}
