/**
 * PoissonDesign design-system detail (问题文档 #6): one system read along four
 * dimensions, switched with a segmented control —
 *
 *  - 主题: 配色 / 字体 / 圆角 / 阴影 / 间距
 *  - 组件: 公共组件 / 业务组件 / 基线 · 模板文件
 *  - 图形: 图标 / 图片素材
 *  - 规范: the design Markdown files (DESIGN.md, imported specs, usage notes)
 *
 * Everything is read from what the system already carries: the parsed kit,
 * the DESIGN.md body, `tokens.css`, and the package's file list.
 */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { WorkspaceCollabContext } from '@open-design/contracts';
import { useI18n } from '../../i18n';
import {
  designSystemStaticUrl,
  fetchDesignSystemFiles,
  fetchDesignSystemStaticText,
} from '../../providers/registry';
import type { DesignKit } from '../../runtime/design-kit';
import { renderMarkdown } from '../../runtime/markdown';
import type { DesignSystemDetail, DesignSystemSummary } from '../../types';
import { RemixIcon } from '../RemixIcon';
import { isUserSystem } from '../design-system-metadata';
import { poissonCopy, type PoissonCopy } from './copy';
import { PoissonComponentCatalog, catalogThemeFrom, type CatalogTheme } from './PoissonComponentCatalog';
import {
  deriveTokens,
  designMdForReading,
  hasBuilderMarker,
  parseBuilderState,
  parseSpecDocs,
} from './ds-builder-model';

const GENERIC_FONT_RE = /(^|,)\s*(serif|sans-serif|monospace|system-ui|ui-sans-serif|ui-serif|ui-monospace|cursive|fantasy)\s*(,|$)/i;

type Dimension = 'theme' | 'components' | 'graphics' | 'specs';

export interface PoissonDesignSystemDimensionsProps {
  system: DesignSystemSummary;
  kit: DesignKit | null;
  detail: DesignSystemDetail | null;
  workspaceContext?: WorkspaceCollabContext | null;
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
const SVG_RE = /\.svg$/i;
const MD_RE = /\.(md|markdown)$/i;
const LOCALIZED_DESIGN_RE = /^DESIGN-[a-z]{2}(-[a-z]{2,4})?\.md$/i;

export function parseCssTokens(text: string | null | undefined): Map<string, string> {
  const tokens = new Map<string, string>();
  if (!text) return tokens;
  const re = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (let match = re.exec(text); match; match = re.exec(text)) {
    tokens.set(match[1]!.toLowerCase(), match[2]!.trim());
  }
  return tokens;
}

function baseName(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path;
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="pd-dsd__section">
      <h3 className="pd-dsd__section-title">
        {title}
        {typeof count === 'number' ? <span className="pd-dsd__count">{count}</span> : null}
      </h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="pd-dsd__empty">{children}</p>;
}

interface ThemeScale {
  radii: Array<{ label: string; value: string }>;
  shadows: Array<{ label: string; value: string }>;
  spacing: Array<{ label: string; value: string }>;
}

function themeScaleFrom(tokens: Map<string, string>, body: string, kit: DesignKit | null): ThemeScale {
  const radii: ThemeScale['radii'] = [];
  const shadows: ThemeScale['shadows'] = [];
  const spacing: ThemeScale['spacing'] = [];
  if (tokens.size > 0) {
    for (const [name, value] of tokens) {
      if (/^radius/.test(name)) radii.push({ label: `--${name}`, value });
      else if (/^(elev|shadow)/.test(name) && value !== 'none' && !/var\(--border\)/.test(value)) shadows.push({ label: `--${name}`, value });
      else if (/^space-\d+$/.test(name)) spacing.push({ label: `--${name}`, value });
    }
  } else if (hasBuilderMarker(body)) {
    const t = deriveTokens(parseBuilderState(body));
    radii.push({ label: 'control', value: `${t.radius}px` }, { label: 'card', value: `${t.radiusCard}px` });
    if (t.shadow !== 'none') shadows.push({ label: 'elevation', value: t.shadow });
    for (const step of [4, 8, 12, 16, 24, 32, 48]) spacing.push({ label: `${step}`, value: `${step}px` });
  }
  if (radii.length === 0 && kit?.layout?.radius) radii.push({ label: 'radius', value: kit.layout.radius });
  if (spacing.length === 0 && kit?.layout?.spacing) spacing.push({ label: 'spacing', value: kit.layout.spacing });
  return { radii, shadows, spacing };
}

function ThemeView({
  kit,
  system,
  tokens,
  body,
  copy,
}: {
  kit: DesignKit | null;
  system: DesignSystemSummary;
  tokens: Map<string, string>;
  body: string;
  copy: PoissonCopy;
}) {
  const colors = kit?.colors?.length
    ? kit.colors
    : (system.swatches ?? []).map((hex, index) => ({ role: '', name: `#${index + 1}`, hex, usage: '' }));
  const fonts = [
    { role: copy.dsdFontDisplay, font: kit?.typography.display, token: tokens.get('font-display') },
    { role: copy.dsdFontBody, font: kit?.typography.body, token: tokens.get('font-body') },
    { role: copy.dsdFontMono, font: kit?.typography.mono, token: tokens.get('font-mono') },
  ].filter((entry) => entry.font || entry.token);
  const scale = themeScaleFrom(tokens, body, kit);
  return (
    <div className="pd-dsd__pane" data-testid="pd-dsd-theme">
      <Section title={copy.dsdColors} count={colors.length}>
        {colors.length > 0 ? (
          <div className="pd-dsd__swatches">
            {colors.map((color, index) => (
              <div key={`${color.hex}-${index}`} className="pd-dsd__swatch">
                <span className="pd-dsd__swatch-chip" style={{ background: color.hex }} />
                <span className="pd-dsd__swatch-name">{color.name || color.role}</span>
                <span className="pd-dsd__swatch-hex">{color.hex.toUpperCase()}</span>
                {color.usage ? <span className="pd-dsd__swatch-usage">{color.usage}</span> : null}
              </div>
            ))}
          </div>
        ) : <Empty>{copy.dsdNone}</Empty>}
      </Section>
      <Section title={copy.dsdFonts} count={fonts.length}>
        {fonts.length > 0 ? (
          <div className="pd-dsd__fonts">
            {fonts.map((entry) => {
              const family = entry.font
                ? [entry.font.family, ...entry.font.fallbacks].filter(Boolean).join(', ')
                : entry.token ?? '';
              // A system's face may not be installed here: end the sample's stack
              // on a generic family so it never lands on the browser's serif.
              const sampleFamily = GENERIC_FONT_RE.test(family)
                ? family
                : [family, entry.role === copy.dsdFontMono ? 'ui-monospace, monospace' : 'system-ui, sans-serif'].filter(Boolean).join(', ');
              return (
                <div key={entry.role} className="pd-dsd__font">
                  <span className="pd-dsd__font-role">{entry.role}</span>
                  <span className="pd-dsd__font-sample" style={{ fontFamily: sampleFamily }}>{copy.dsdFontSample}</span>
                  <span className="pd-dsd__font-family" title={family}>{entry.font?.family ?? family}</span>
                </div>
              );
            })}
          </div>
        ) : <Empty>{copy.dsdNone}</Empty>}
      </Section>
      <Section title={copy.dsdRadius} count={scale.radii.length}>
        {scale.radii.length > 0 ? (
          <div className="pd-dsd__chips">
            {scale.radii.map((radius) => (
              <div key={radius.label} className="pd-dsd__radius">
                <span className="pd-dsd__radius-box" style={{ borderRadius: radius.value }} />
                <span className="pd-dsd__meta-label">{radius.label}</span>
                <span className="pd-dsd__meta-value">{radius.value}</span>
              </div>
            ))}
          </div>
        ) : <Empty>{copy.dsdNone}</Empty>}
      </Section>
      <Section title={copy.dsdShadow} count={scale.shadows.length}>
        {scale.shadows.length > 0 ? (
          <div className="pd-dsd__chips">
            {scale.shadows.map((shadow) => (
              <div key={shadow.label} className="pd-dsd__shadow">
                <span className="pd-dsd__shadow-box" style={{ boxShadow: shadow.value }} />
                <span className="pd-dsd__meta-label">{shadow.label}</span>
                <span className="pd-dsd__meta-value" title={shadow.value}>{shadow.value}</span>
              </div>
            ))}
          </div>
        ) : <Empty>{copy.dsdNone}</Empty>}
      </Section>
      <Section title={copy.dsdSpacing} count={scale.spacing.length}>
        {scale.spacing.length > 0 ? (
          <div className="pd-dsd__spacing">
            {scale.spacing.map((space) => (
              <div key={space.label} className="pd-dsd__space">
                <span className="pd-dsd__meta-label">{space.label}</span>
                <span className="pd-dsd__space-bar" style={{ width: /^\d+(\.\d+)?px$/.test(space.value) ? space.value : '8px' } as CSSProperties} />
                <span className="pd-dsd__meta-value">{space.value}</span>
              </div>
            ))}
          </div>
        ) : <Empty>{copy.dsdNone}</Empty>}
      </Section>
    </div>
  );
}

/**
 * A component / baseline file of the system. 问题2 #12: viewing it opens a
 * drawer over the detail instead of leaving the page for a new window.
 */
function FileCard({
  path,
  url,
  preview,
  viewLabel,
  onView,
}: {
  path: string;
  url: string;
  preview: boolean;
  viewLabel: string;
  onView: (path: string) => void;
}) {
  return (
    <div
      className="pd-dsd__file"
      role="button"
      tabIndex={0}
      title={`${viewLabel} ${path}`}
      data-testid={`pd-dsd-file-${path}`}
      onClick={() => onView(path)}
      onKeyDown={(event) => {
        if (['Enter', ' '].includes(event.key)) {
          event.preventDefault();
          onView(path);
        }
      }}
    >
      {preview ? (
        <span className="pd-dsd__file-thumb">
          {/* Static fixture pages: no scripts, no same-origin access. */}
          <iframe src={url} title={path} sandbox="" loading="lazy" tabIndex={-1} />
        </span>
      ) : (
        <span className="pd-dsd__file-thumb is-glyph" aria-hidden>
          <RemixIcon name={/\.(css|json|js|ts)$/i.test(path) ? 'file-code-line' : 'file-line'} size={22} />
        </span>
      )}
      <span className="pd-dsd__file-meta">
        <span className="pd-dsd__file-name">{baseName(path)}</span>
        <span className="pd-dsd__file-path">{path}</span>
      </span>
      <span className="pd-dsd__file-open" aria-hidden>
        <RemixIcon name="eye-line" size={14} />
      </span>
    </div>
  );
}

/** 问题2 #12: a file of the system, read in a drawer on the right. */
function FileDrawer({
  path,
  url,
  systemId,
  workspaceContext,
  copy,
  onClose,
}: {
  path: string;
  url: string;
  systemId: string;
  workspaceContext?: WorkspaceCollabContext | null;
  copy: PoissonCopy;
  onClose: () => void;
}) {
  const isPage = /\.html?$/i.test(path);
  const [text, setText] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setText(undefined);
    if (isPage) return undefined;
    let cancelled = false;
    void fetchDesignSystemStaticText(systemId, path, workspaceContext).then((next) => {
      if (!cancelled) setText(next);
    });
    return () => {
      cancelled = true;
    };
  }, [isPage, path, systemId, workspaceContext]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (['Escape', 'Esc'].includes(event.key)) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="pd-drawer-backdrop"
      data-testid="pd-dsd-drawer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="pd-drawer" role="dialog" aria-modal="true" aria-label={path}>
        <header className="pd-drawer__head">
          <span className="pd-drawer__icon" aria-hidden>
            <RemixIcon name={isPage ? 'pages-line' : 'file-code-line'} size={16} />
          </span>
          <div className="pd-drawer__titles">
            <b title={path}>{baseName(path)}</b>
            <span title={path}>{path}</span>
          </div>
          <a
            className="pd-icon-btn"
            href={url}
            target="_blank"
            rel="noreferrer noopener"
            title={copy.dsdOpen}
            aria-label={copy.dsdOpen}
          >
            <RemixIcon name="external-link-line" size={15} />
          </a>
          <button
            type="button"
            className="pd-icon-btn"
            onClick={onClose}
            title={copy.dsdClose}
            aria-label={copy.dsdClose}
            data-testid="pd-dsd-drawer-close"
          >
            <RemixIcon name="close-line" size={16} />
          </button>
        </header>
        <div className="pd-drawer__body">
          {isPage ? (
            <iframe className="pd-drawer__frame" src={url} title={path} sandbox="allow-scripts" />
          ) : text === undefined ? (
            <Empty>{copy.loading}</Empty>
          ) : text === null || text.trim() === '' ? (
            <Empty>{copy.dsdSpecEmpty}</Empty>
          ) : (
            <pre className="pd-drawer__code">{text}</pre>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function ComponentsView({
  files,
  urlFor,
  copy,
  theme,
  zh,
  onView,
}: {
  files: string[];
  urlFor: (path: string) => string;
  copy: PoissonCopy;
  theme: CatalogTheme;
  zh: boolean;
  onView: (path: string) => void;
}) {
  const common = files.filter((path) => /(^|\/)components?(\.manifest)?\.(html|json)$/i.test(path) || /^components\//i.test(path));
  const business = files.filter((path) => /^system\/artifacts\/.+\.html?$/i.test(path) || /^(business|patterns|blocks)\//i.test(path));
  const used = new Set([...common, ...business]);
  const baseline = files.filter((path) => !used.has(path) && (
    /^preview\/.+\.html?$/i.test(path)
    || /^templates?\//i.test(path)
    || /(^|\/)(tokens\.css|design-tokens\.json|tailwind-v4\.css)$/i.test(path)
  ));
  const cards = (paths: string[]) => (
    <div className="pd-dsd__files">
      {paths.map((path) => (
        <FileCard
          key={path}
          path={path}
          url={urlFor(path)}
          preview={/\.html?$/i.test(path)}
          viewLabel={copy.dsdView}
          onView={onView}
        />
      ))}
    </div>
  );
  return (
    <div className="pd-dsd__pane" data-testid="pd-dsd-components">
      {/* 问题2 #12: the representative components of each group, in this
          system's own look, ahead of the files it ships with. */}
      <Section title={copy.dsdCatalog}>
        <p className="pd-dsd__hint pd-dsd__hint--section">{copy.dsdCatalogHint}</p>
        <PoissonComponentCatalog theme={theme} zh={zh} />
      </Section>
      <Section title={copy.dsdCommonComponents} count={common.length}>
        {common.length > 0 ? cards(common) : <Empty>{copy.dsdNoCommon}</Empty>}
      </Section>
      <Section title={copy.dsdBusinessComponents} count={business.length}>
        {business.length > 0 ? cards(business) : <Empty>{copy.dsdNoBusiness}</Empty>}
      </Section>
      <Section title={copy.dsdBaselineFiles} count={baseline.length}>
        {baseline.length > 0 ? cards(baseline) : <Empty>{copy.dsdNoBaseline}</Empty>}
      </Section>
    </div>
  );
}

function GraphicsView({
  kit,
  files,
  urlFor,
  copy,
}: {
  kit: DesignKit | null;
  files: string[];
  urlFor: (path: string) => string;
  copy: PoissonCopy;
}) {
  const assetFiles = files.filter((path) => !/^preview\//i.test(path) && !/^source\//i.test(path));
  const iconUrls = [
    ...(kit?.logoSrc ? [{ key: 'logo', url: kit.logoSrc, label: 'logo' }] : []),
    ...(kit?.logoAlternates ?? []).map((url, index) => ({ key: `logo-${index}`, url, label: `logo ${index + 2}` })),
    ...assetFiles.filter((path) => SVG_RE.test(path)).map((path) => ({ key: path, url: urlFor(path), label: baseName(path) })),
  ];
  const seen = new Set<string>();
  const icons = iconUrls.filter((icon) => (seen.has(icon.url) ? false : (seen.add(icon.url), true)));
  const images = [
    ...assetFiles.filter((path) => IMAGE_RE.test(path)).map((path) => ({ key: path, url: urlFor(path), label: baseName(path) })),
    ...(kit?.imagery?.samples ?? []).map((sample, index) => ({ key: `sample-${index}`, url: sample.url, label: sample.caption ?? `#${index + 1}` })),
  ].filter((image) => (seen.has(image.url) ? false : (seen.add(image.url), true)));
  return (
    <div className="pd-dsd__pane" data-testid="pd-dsd-graphics">
      <Section title={copy.dsdIcons} count={icons.length}>
        {icons.length > 0 ? (
          <div className="pd-dsd__icons">
            {icons.map((icon) => (
              <a key={icon.key} className="pd-dsd__icon" href={icon.url} target="_blank" rel="noreferrer noopener" title={icon.label}>
                <img src={icon.url} alt={icon.label} loading="lazy" />
                <span>{icon.label}</span>
              </a>
            ))}
          </div>
        ) : <Empty>{copy.dsdNoIcons}</Empty>}
      </Section>
      <Section title={copy.dsdImages} count={images.length}>
        {images.length > 0 ? (
          <div className="pd-dsd__images">
            {images.map((image) => (
              <a key={image.key} className="pd-dsd__image" href={image.url} target="_blank" rel="noreferrer noopener" title={image.label}>
                <img src={image.url} alt={image.label} loading="lazy" />
                <span>{image.label}</span>
              </a>
            ))}
          </div>
        ) : <Empty>{copy.dsdNoImages}</Empty>}
      </Section>
    </div>
  );
}

interface SpecEntry {
  id: string;
  title: string;
  content?: string;
  path?: string;
}

function SpecsView({
  system,
  body,
  files,
  workspaceContext,
  copy,
}: {
  system: DesignSystemSummary;
  body: string;
  files: string[];
  workspaceContext?: WorkspaceCollabContext | null;
  copy: PoissonCopy;
}) {
  const entries = useMemo<SpecEntry[]>(() => {
    const list: SpecEntry[] = [{ id: 'DESIGN.md', title: 'DESIGN.md', content: designMdForReading(body) }];
    for (const spec of parseSpecDocs(body)) {
      list.push({ id: `spec:${spec.name}`, title: spec.name, content: spec.content });
    }
    for (const path of files) {
      if (!MD_RE.test(path) || path === 'DESIGN.md' || LOCALIZED_DESIGN_RE.test(baseName(path))) continue;
      list.push({ id: path, title: path, path });
    }
    return list;
  }, [body, files]);
  const [activeId, setActiveId] = useState<string>('DESIGN.md');
  const [loaded, setLoaded] = useState<Record<string, string | null>>({});
  const active = entries.find((entry) => entry.id === activeId) ?? entries[0]!;

  useEffect(() => {
    if (!active.path || active.id in loaded) return undefined;
    let cancelled = false;
    void fetchDesignSystemStaticText(system.id, active.path, workspaceContext).then((text) => {
      if (!cancelled) setLoaded((prev) => ({ ...prev, [active.id]: text }));
    });
    return () => {
      cancelled = true;
    };
  }, [active, loaded, system.id, workspaceContext]);

  const content = active.content ?? (active.id in loaded ? loaded[active.id] : undefined);
  return (
    <div className="pd-dsd__pane pd-dsd__specs" data-testid="pd-dsd-specs">
      <nav className="pd-dsd__spec-list" aria-label={copy.dsdSpecFiles}>
        <div className="pd-dsd__spec-list-title">{copy.dsdSpecFiles}</div>
        {entries.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`pd-dsd__spec-item${entry.id === active.id ? ' is-active' : ''}`}
            onClick={() => setActiveId(entry.id)}
            title={entry.title}
          >
            <RemixIcon name="file-text-line" size={14} />
            <span>{entry.title}</span>
          </button>
        ))}
      </nav>
      <article className="pd-dsd__spec-body">
        {content === undefined ? (
          <Empty>{copy.loading}</Empty>
        ) : content === null || content.trim() === '' ? (
          <Empty>{copy.dsdSpecEmpty}</Empty>
        ) : (
          <div className="pd-dsd__markdown">{renderMarkdown(content)}</div>
        )}
      </article>
    </div>
  );
}

export function PoissonDesignSystemDimensions({
  system,
  kit,
  detail,
  workspaceContext,
}: PoissonDesignSystemDimensionsProps) {
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  const [dimension, setDimension] = useState<Dimension>('theme');
  const body = detail?.body ?? '';

  // Presets report what /static can serve; user systems list their own dir.
  const packageFiles = detail?.packageInfo?.availableFiles;
  const [userFiles, setUserFiles] = useState<string[]>([]);
  useEffect(() => {
    if (!isUserSystem(system)) return undefined;
    let cancelled = false;
    void fetchDesignSystemFiles(system.id, workspaceContext).then((list) => {
      if (!cancelled) setUserFiles(list.filter((file) => file.kind !== 'folder').map((file) => file.path));
    });
    return () => {
      cancelled = true;
    };
  }, [system, workspaceContext]);
  const files = useMemo(
    () => (Array.isArray(packageFiles) && packageFiles.length > 0 ? packageFiles : userFiles),
    [packageFiles, userFiles],
  );

  const [tokensText, setTokensText] = useState<string | null>(null);
  const hasTokensFile = files.includes('tokens.css');
  useEffect(() => {
    setTokensText(null);
    if (!hasTokensFile) return undefined;
    let cancelled = false;
    void fetchDesignSystemStaticText(system.id, 'tokens.css', workspaceContext).then((text) => {
      if (!cancelled) setTokensText(text);
    });
    return () => {
      cancelled = true;
    };
  }, [hasTokensFile, system.id, workspaceContext]);
  const tokens = useMemo(() => parseCssTokens(tokensText), [tokensText]);
  const urlFor = (path: string) => designSystemStaticUrl(system.id, path, workspaceContext);
  const catalogTheme = useMemo(
    () => catalogThemeFrom({ kit, tokens, body, swatches: system.swatches ?? [] }),
    [kit, tokens, body, system.swatches],
  );
  const zh = locale === 'zh-CN' || locale === 'zh-TW';
  // 问题2 #12: the component / baseline file open in the drawer.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);

  const tabs: Array<{ id: Dimension; label: string }> = [
    { id: 'theme', label: copy.dimTheme },
    { id: 'components', label: copy.dimComponents },
    { id: 'graphics', label: copy.dimGraphics },
    { id: 'specs', label: copy.dimSpecs },
  ];

  return (
    <div className="pd-dsd__dims">
      <div className="pd-dsd__seg" role="tablist" aria-label={copy.dsdDimensions} data-testid="pd-dsd-dimensions">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={dimension === tab.id}
            className={`pd-dsd__seg-item${dimension === tab.id ? ' is-active' : ''}`}
            data-testid={`pd-dsd-tab-${tab.id}`}
            onClick={() => setDimension(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <p className="pd-dsd__hint">
        {dimension === 'theme' ? copy.dsdThemeHint
          : dimension === 'components' ? copy.dsdComponentsHint
            : dimension === 'graphics' ? copy.dsdGraphicsHint
              : copy.dsdSpecsHint}
      </p>
      {dimension === 'theme' ? (
        <ThemeView kit={kit} system={system} tokens={tokens} body={body} copy={copy} />
      ) : dimension === 'components' ? (
        <ComponentsView
          files={files}
          urlFor={urlFor}
          copy={copy}
          theme={catalogTheme}
          zh={zh}
          onView={setDrawerPath}
        />
      ) : dimension === 'graphics' ? (
        <GraphicsView kit={kit} files={files} urlFor={urlFor} copy={copy} />
      ) : (
        <SpecsView system={system} body={body} files={files} workspaceContext={workspaceContext} copy={copy} />
      )}
      {drawerPath ? (
        <FileDrawer
          path={drawerPath}
          url={urlFor(drawerPath)}
          systemId={system.id}
          workspaceContext={workspaceContext}
          copy={copy}
          onClose={() => setDrawerPath(null)}
        />
      ) : null}
    </div>
  );
}
