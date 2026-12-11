import { afterEach, describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { buildManualEditBridge, manualEditStableIdForElement } from '../../src/edit-mode/bridge';
import {
  parseManualEditFragmentTargetId,
  resolveManualEditFragmentFile,
} from '../../src/edit-mode/fragment-targets';
import { applyManualEditPatch } from '../../src/edit-mode/source-patches';

// Markup a prototype module keeps in src/modules/<name>/<name>.html and inserts
// at runtime through src/core/template.js.
const WEATHER_FRAGMENT = `<section class="m-weather">
  <div class="weather-card weather-search">
    <h1 class="weather-title">天气查询</h1>
    <button type="button" data-city="北京">北京</button>
  </div>
  <div class="weather-content" data-ref="content">
    <h2 class="now-city" data-field="city">--</h2>
    <p class="now-date" data-od-id="authored-date">--</p>
  </div>
</section>
`;

const PROJECT_RAW = 'http://preview.test/api/projects/p1/raw/';

type Posted = { type?: string; target?: { id: string; outerHtml: string; attributes: Record<string, string> } };

function bootPreview(
  responses: Record<string, { body: string; contentType?: string }>,
  baseUrl = PROJECT_RAW,
) {
  const posts: Posted[] = [];
  const dom = new JSDOM(
    `<!doctype html><html><head></head><body><main id="app" data-od-id="path-0"></main>${buildManualEditBridge(false)}</body></html>`,
    {
      url: baseUrl,
      runScripts: 'dangerously',
      beforeParse(window) {
        const win = window as unknown as Record<string, unknown>;
        win.Response = Response;
        win.Headers = Headers;
        win.fetch = async (input: unknown) => {
          const raw = typeof input === 'string'
            ? input
            : String((input as { url?: string; href?: string }).url ?? (input as { href?: string }).href);
          const match = responses[new URL(raw, baseUrl).href];
          if (!match) return new Response('missing', { status: 404 });
          return new Response(match.body, {
            status: 200,
            headers: { 'content-type': match.contentType ?? 'text/html; charset=utf-8' },
          });
        };
      },
    },
  );
  dom.window.parent.postMessage = ((message: unknown) => {
    posts.push(message as Posted);
  }) as typeof dom.window.parent.postMessage;
  return { dom, posts };
}

async function fetchText(dom: JSDOM, url: string, init?: RequestInit): Promise<string> {
  const response = await (dom.window.fetch as typeof fetch)(url, init);
  return response.text();
}

function fragmentNodes(dom: JSDOM, html: string): DocumentFragment {
  const template = dom.window.document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

describe('manual edit bridge: runtime-loaded HTML fragments', () => {
  const doms: JSDOM[] = [];
  afterEach(() => {
    doms.splice(0).forEach((dom) => dom.window.close());
    Reflect.deleteProperty(globalThis, 'DOMParser');
  });

  it('tags fragment nodes with their fragment file and a fragment-local source path', async () => {
    const { dom } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    });
    doms.push(dom);

    const html = await fetchText(dom, './src/modules/weather/weather.html');
    const nodes = fragmentNodes(dom, html);
    const section = nodes.querySelector('section')!;
    const city = nodes.querySelector('h2.now-city')!;
    const date = nodes.querySelector('p.now-date')!;

    expect(section.getAttribute('data-od-source-file')).toBe('src/modules/weather/weather.html');
    expect(section.getAttribute('data-od-source-path')).toBe('src/modules/weather/weather.html::path-0');
    expect(city.getAttribute('data-od-source-path')).toBe('src/modules/weather/weather.html::path-0-1-0');
    expect(city.getAttribute('data-od-runtime-id')).toBe('src/modules/weather/weather.html::path-0-1-0');
    // An authored data-od-id inside a fragment only means something there; the
    // fragment-qualified id is what the host can route.
    expect(manualEditStableIdForElement(date)).toBe('src/modules/weather/weather.html::path-0-1-1');
  });

  it('produces ids the host can resolve and patch in the fragment source', async () => {
    const { dom } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    });
    doms.push(dom);
    globalThis.DOMParser = dom.window.DOMParser;

    const nodes = fragmentNodes(dom, await fetchText(dom, './src/modules/weather/weather.html'));
    const title = nodes.querySelector('h1.weather-title')!;
    const parsed = parseManualEditFragmentTargetId(title.getAttribute('data-od-source-path')!)!;

    expect(resolveManualEditFragmentFile('index.html', parsed.file)).toBe('src/modules/weather/weather.html');
    const result = applyManualEditPatch(WEATHER_FRAGMENT, { id: parsed.localId, kind: 'set-text', value: '城市天气' });
    expect(result.ok).toBe(true);
    expect(result.source).toContain('<h1 class="weather-title">城市天气</h1>');
    expect(result.source).toContain('<h2 class="now-city" data-field="city">--</h2>');
    // Bridge markers never leak into the persisted fragment.
    expect(result.source).not.toMatch(/data-od-(?:source|runtime)/);
  });

  it('reports fragment paths relative to a viewed file in a subdirectory', async () => {
    const pageBase = `${PROJECT_RAW}pages/`;
    const { dom } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    }, pageBase);
    doms.push(dom);

    const nodes = fragmentNodes(dom, await fetchText(dom, '../src/modules/weather/weather.html'));
    const file = nodes.querySelector('section')!.getAttribute('data-od-source-file')!;

    expect(file).toBe('../src/modules/weather/weather.html');
    expect(resolveManualEditFragmentFile('pages/mobile.html', file)).toBe('src/modules/weather/weather.html');
  });

  it('leaves full documents, non-HTML, non-GET and parse-unsafe fragments untouched', async () => {
    const fullDocument = '<!doctype html><html><body><main><p>Page</p></main></body></html>';
    const styled = '<style>.a { color: red; }</style><p class="a">Styled</p>';
    const { dom } = bootPreview({
      [`${PROJECT_RAW}page.html`]: { body: fullDocument },
      [`${PROJECT_RAW}styled.html`]: { body: styled },
      [`${PROJECT_RAW}data.html`]: { body: '<p>json?</p>', contentType: 'application/json' },
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
      [`${PROJECT_RAW}data.json`]: { body: '{"a":1}', contentType: 'application/json' },
    });
    doms.push(dom);

    expect(await fetchText(dom, './page.html')).toBe(fullDocument);
    expect(await fetchText(dom, './styled.html')).toBe(styled);
    expect(await fetchText(dom, './data.html')).toBe('<p>json?</p>');
    expect(await fetchText(dom, './data.json')).toBe('{"a":1}');
    expect(await fetchText(dom, './src/modules/weather/weather.html', { method: 'POST' })).toBe(WEATHER_FRAGMENT);
  });

  it('re-tags a frozen copy of fragment markup that replaced the live render', async () => {
    const { dom, posts } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    });
    doms.push(dom);
    await fetchText(dom, './src/modules/weather/weather.html');

    // Entering Edit right after load: the host restores the URL preview's DOM
    // (rendered by the app, never seen by this bridge) over the srcDoc body.
    const frozen = WEATHER_FRAGMENT
      .replace('data-field="city">--', 'data-field="city">北京')
      .replace('<p class="now-date" data-od-id="authored-date">--</p>', '<p class="now-date" data-od-id="authored-date">2026</p><div class="runtime-extra">x</div>');
    dom.window.document.body.innerHTML = `<main id="app" data-od-id="path-0">${frozen}</main>`;
    const win = dom.window as unknown as { __odEditReapplyFragmentAnnotations: () => number };
    expect(win.__odEditReapplyFragmentAnnotations()).toBeGreaterThan(0);

    const city = dom.window.document.querySelector('h2.now-city')!;
    expect(city.getAttribute('data-od-source-path')).toBe('src/modules/weather/weather.html::path-0-1-0');
    expect(city.getAttribute('data-od-source-file')).toBe('src/modules/weather/weather.html');
    expect(dom.window.document.querySelector('.runtime-extra')!.hasAttribute('data-od-source-path')).toBe(false);
    expect(dom.window.document.querySelector('main')!.hasAttribute('data-od-source-file')).toBe(false);
    // Idempotent once tagged.
    expect(win.__odEditReapplyFragmentAnnotations()).toBe(0);

    dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
      data: { type: 'od-edit-mode', enabled: true },
    }));
    city.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(posts.find((message) => message.type === 'od-edit-select')?.target?.id)
      .toBe('src/modules/weather/weather.html::path-0-1-0');
  });

  it('does not tag unrelated nodes that only share a tag with a fragment root', async () => {
    const { dom } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    });
    doms.push(dom);
    await fetchText(dom, './src/modules/weather/weather.html');

    dom.window.document.body.innerHTML = '<main id="app"><section class="other"><h1>Other</h1></section></main>';
    const win = dom.window as unknown as { __odEditReapplyFragmentAnnotations: () => number };
    expect(win.__odEditReapplyFragmentAnnotations()).toBe(0);
    expect(dom.window.document.querySelector('[data-od-source-file]')).toBeNull();
  });

  it('selects a fragment node instead of the shell mount point', async () => {
    const { dom, posts } = bootPreview({
      [`${PROJECT_RAW}src/modules/weather/weather.html`]: { body: WEATHER_FRAGMENT },
    });
    doms.push(dom);

    const app = dom.window.document.getElementById('app')!;
    app.replaceChildren(fragmentNodes(dom, await fetchText(dom, './src/modules/weather/weather.html')));
    dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
      data: { type: 'od-edit-mode', enabled: true },
    }));

    dom.window.document.querySelector('h2.now-city')!.dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }),
    );

    const selected = posts.find((message) => message.type === 'od-edit-select')?.target;
    expect(selected?.id).toBe('src/modules/weather/weather.html::path-0-1-0');
    expect(selected?.outerHtml).toBe('<h2 class="now-city" data-field="city">--</h2>');
    expect(selected?.attributes).not.toHaveProperty('data-od-source-file');
  });
});
