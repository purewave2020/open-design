import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useWorkspaceContext } from '../../collab/useWorkspaceContext';
import {
  createDesignSystemDraft,
  designSystemStaticUrl,
  ensureDesignSystemWorkspace,
  fetchDesignSystem,
  fetchDesignSystemFiles,
  syncDesignSystemAssetsFromWorkspace,
  updateDesignSystemDraft,
  uploadProjectFiles,
} from '../../providers/registry';
import { useBrandExtract } from '../../runtime/useBrandExtract';
import { getProject } from '../../state/projects';
import type { DesignSystemSummary, Project } from '../../types';
import { Icon } from '../Icon';
import { RemixIcon } from '../RemixIcon';
import {
  appendSpecDocs,
  BUILDER_PRESETS,
  buildDesignMd,
  DEFAULT_BUILDER_STATE,
  deriveTokens,
  FONT_OPTIONS,
  isHex,
  normalizeHex,
  parseBuilderState,
  parseSpecDocs,
  PRIMARY_SWATCHES,
  type BuilderState,
  type BuilderTokens,
  type SpecDoc,
} from './ds-builder-model';

/** Where imported icons / images land inside the design system. */
const GRAPHICS_DIR = 'assets/graphics';
const GRAPHIC_FILE_RE = /\.(svg|png|jpe?g|gif|webp|avif)$/i;
const SPEC_FILE_RE = /\.(md|markdown|txt)$/i;
const MAX_GRAPHIC_BYTES = 5 * 1024 * 1024;
const MAX_SPEC_BYTES = 512 * 1024;

export interface PoissonDesignSystemBuilderProps {
  mode: 'create' | 'edit';
  /** Edit mode: the user design system being edited. */
  system?: DesignSystemSummary | null;
  onBack: () => void;
  /** Create mode: the new design system was saved. */
  onCreated?: (designSystemId: string) => void;
  /** Edit mode: the changes were saved. */
  onSaved?: (designSystemId: string) => void;
  /** "从网站导入" started a brand extraction project (create mode only). */
  onImported?: (projectId: string, project: Project | undefined, conversationId?: string | null) => void;
  onSystemsRefresh?: () => Promise<void> | void;
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  testId,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  testId?: string;
}) {
  return (
    <div className="pdb-seg" role="radiogroup" data-testid={testId}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`pdb-seg__item${value === option.value ? ' is-active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="pdb-field">
      <div className="pdb-field__label">
        <span>{label}</span>
        {hint ? <span className="pdb-field__hint">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function ColorInput({
  value,
  onChange,
  testId,
}: {
  value: string;
  onChange: (hex: string) => void;
  testId?: string;
}) {
  const [draft, setDraft] = useState(value.toUpperCase());
  useEffect(() => setDraft(value.toUpperCase()), [value]);
  return (
    <div className="pdb-color">
      <label className="pdb-color__swatch" style={{ background: value }}>
        <input
          type="color"
          value={normalizeHex(value)}
          aria-label="选择颜色"
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <input
        className="pdb-color__hex"
        value={draft}
        data-testid={testId}
        spellCheck={false}
        maxLength={7}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (isHex(next)) onChange(normalizeHex(next));
        }}
        onBlur={() => setDraft(value.toUpperCase())}
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pdb-section">
      <h3 className="pdb-section__title">{title}</h3>
      {children}
    </section>
  );
}

function previewVars(tokens: BuilderTokens): CSSProperties {
  return {
    '--ds-primary': tokens.primary,
    '--ds-primary-hover': tokens.primaryHover,
    '--ds-primary-soft': tokens.primarySoft,
    '--ds-on-primary': tokens.onPrimary,
    '--ds-secondary': tokens.secondary,
    '--ds-tertiary': tokens.tertiary,
    '--ds-bg': tokens.background,
    '--ds-surface': tokens.surface,
    '--ds-surface-alt': tokens.surfaceAlt,
    '--ds-border': tokens.border,
    '--ds-fg': tokens.foreground,
    '--ds-muted': tokens.muted,
    '--ds-success': tokens.success,
    '--ds-warning': tokens.warning,
    '--ds-danger': tokens.danger,
    '--ds-info': tokens.info,
    '--ds-radius': `${tokens.radius}px`,
    '--ds-radius-card': `${tokens.radiusCard}px`,
    '--ds-control': `${tokens.control}px`,
    '--ds-pad': `${tokens.pad}px`,
    '--ds-gap': `${tokens.gap}px`,
    '--ds-shadow': tokens.shadow,
    '--ds-font-heading': tokens.headingStack,
    '--ds-font-body': tokens.bodyStack,
    '--ds-font-size': `${tokens.baseSize}px`,
  } as CSSProperties;
}

function LivePreview({ state, tokens }: { state: BuilderState; tokens: BuilderTokens }) {
  const swatches: Array<[string, string]> = [
    ['Primary', tokens.primary],
    ['Secondary', tokens.secondary],
    ['Tertiary', tokens.tertiary],
    ['Background', tokens.background],
    ['Surface', tokens.surface],
    ['Border', tokens.border],
    ['Foreground', tokens.foreground],
    ['Muted', tokens.muted],
  ];
  const name = state.name.trim() || '未命名设计体系';
  const [switchOn, setSwitchOn] = useState(true);
  const [checked, setChecked] = useState(true);
  const bars = [62, 84, 48, 96, 72, 58, 88];
  return (
    <div className={`pdb-sheet pdb-sheet--${state.mode}`} style={previewVars(tokens)} data-testid="pdb-live-preview">
      <header className="pdb-sheet__head">
        <span className="pdb-sheet__logo">{name.slice(0, 1).toUpperCase()}</span>
        <div className="pdb-sheet__titles">
          <div className="pdb-sheet__name">{name}</div>
          <div className="pdb-sheet__desc">{state.description.trim() || '实时预览：调整左侧参数，这里会同步更新。'}</div>
        </div>
        <span className="pdb-tag pdb-tag--primary">{state.mode === 'dark' ? '深色' : '浅色'}</span>
      </header>

      <div className="pdb-block">
        <div className="pdb-block__label">颜色</div>
        <div className="pdb-swatches">
          {swatches.map(([label, color]) => (
            <div key={label} className="pdb-swatch">
              <span className="pdb-swatch__chip" style={{ background: color }} />
              <span className="pdb-swatch__name">{label}</span>
              <span className="pdb-swatch__hex">{color.toUpperCase()}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="pdb-block">
        <div className="pdb-block__label">字体 · {tokens.headingLabel.split('（')[0]} / {tokens.bodyLabel.split('（')[0]}</div>
        <div className="pdb-type">
          <div className="pdb-type__display">设计让体验更简单</div>
          <div className="pdb-type__h2">Design system that scales</div>
          <p className="pdb-type__body">
            正文示例：好的设计体系让团队用同一种语言沟通，颜色、字体、间距和组件保持一致，界面更清晰，开发更高效。
          </p>
          <div className="pdb-type__caption">说明文字 Caption · {tokens.baseSize - 2}px</div>
        </div>
      </div>

      <div className="pdb-block">
        <div className="pdb-block__label">组件</div>
        <div className="pdb-row">
          <button type="button" className="pdb-btn pdb-btn--primary">主要按钮</button>
          <button type="button" className="pdb-btn pdb-btn--secondary">次要按钮</button>
          <button type="button" className="pdb-btn pdb-btn--outline">描边按钮</button>
          <button type="button" className="pdb-btn pdb-btn--text">文字按钮</button>
        </div>
        <div className="pdb-row">
          <label className="pdb-input">
            <RemixIcon name="search-line" size={15} />
            <input placeholder="搜索内容…" readOnly />
          </label>
          <label className="pdb-input pdb-input--focus">
            <input value="已聚焦的输入框" readOnly />
          </label>
        </div>
        <div className="pdb-row pdb-row--center">
          <button
            type="button"
            className={`pdb-switch${switchOn ? ' is-on' : ''}`}
            aria-pressed={switchOn}
            onClick={() => setSwitchOn((v) => !v)}
          >
            <span />
          </button>
          <span className="pdb-text">开关</span>
          <button
            type="button"
            className={`pdb-check${checked ? ' is-on' : ''}`}
            aria-pressed={checked}
            onClick={() => setChecked((v) => !v)}
          >
            {checked ? <Icon name="check" size={12} /> : null}
          </button>
          <span className="pdb-text">复选框</span>
          <span className="pdb-tag pdb-tag--success">成功</span>
          <span className="pdb-tag pdb-tag--warning">警告</span>
          <span className="pdb-tag pdb-tag--danger">错误</span>
          <span className="pdb-tag pdb-tag--info">信息</span>
        </div>
        <div className="pdb-alert">
          <RemixIcon name="information-line" size={16} />
          <span>提示：主色只用于可交互元素和关键强调。</span>
        </div>
      </div>

      <div className="pdb-block">
        <div className="pdb-block__label">示例界面</div>
        <div className="pdb-demo">
          <div className="pdb-card pdb-login">
            <div className="pdb-card__title">欢迎回来</div>
            <div className="pdb-card__sub">登录以继续使用</div>
            <label className="pdb-input"><input placeholder="邮箱 / 手机号" readOnly /></label>
            <label className="pdb-input"><input placeholder="密码" type="password" readOnly /></label>
            <button type="button" className="pdb-btn pdb-btn--primary pdb-btn--block">登录</button>
            <div className="pdb-card__foot">还没有账号？<span className="pdb-link">立即注册</span></div>
          </div>
          <div className="pdb-card pdb-stats">
            <div className="pdb-stats__head">
              <div>
                <div className="pdb-card__sub">本周访问量</div>
                <div className="pdb-stats__num">128,430</div>
              </div>
              <span className="pdb-tag pdb-tag--success">+12.5%</span>
            </div>
            <div className="pdb-bars" aria-hidden>
              {bars.map((h, i) => (
                <span
                  key={i}
                  style={{
                    height: `${h}%`,
                    background: i % 3 === 0 ? 'var(--ds-primary)' : i % 3 === 1 ? 'var(--ds-secondary)' : 'var(--ds-tertiary)',
                  }}
                />
              ))}
            </div>
            <div className="pdb-list">
              {['设计评审', '组件规范', '上线发布'].map((label, i) => (
                <div key={label} className="pdb-list__row">
                  <span className="pdb-list__dot" style={{ background: i === 0 ? 'var(--ds-primary)' : i === 1 ? 'var(--ds-secondary)' : 'var(--ds-tertiary)' }} />
                  <span className="pdb-text">{label}</span>
                  <span className="pdb-muted">{['进行中', '待开始', '已完成'][i]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 新建 / 编辑设计体系 — a Stitch-style visual builder: knobs on the left, the
 * system rendered live on the right. Saving writes a DESIGN.md (plus the knob
 * snapshot) through the regular design-system API; nothing here talks to
 * GitHub or Figma.
 */
export function PoissonDesignSystemBuilder({
  mode,
  system = null,
  onBack,
  onCreated,
  onSaved,
  onImported,
  onSystemsRefresh,
}: PoissonDesignSystemBuilderProps) {
  const { context: workspaceContext } = useWorkspaceContext();
  const brandExtract = useBrandExtract();
  const [state, setState] = useState<BuilderState>(() => ({
    ...DEFAULT_BUILDER_STATE,
    name: system?.title ?? '',
    description: system?.summary ?? '',
  }));
  const [loading, setLoading] = useState(mode === 'edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  // 问题文档 #6: 图形 (icons / images) and 规范 (Markdown specs) can be imported.
  const [specs, setSpecs] = useState<SpecDoc[]>([]);
  const [graphics, setGraphics] = useState<File[]>([]);
  const [existingGraphics, setExistingGraphics] = useState<string[]>([]);
  const [importNote, setImportNote] = useState<string | null>(null);
  // A design system created here whose graphics upload then failed: the next
  // save updates it instead of creating a second one.
  const [savedId, setSavedId] = useState<string | null>(null);
  const graphicsInputRef = useRef<HTMLInputElement | null>(null);
  const specsInputRef = useRef<HTMLInputElement | null>(null);
  const graphicPreviews = useMemo(
    () => graphics.map((file) => ({ file, url: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '' })),
    [graphics],
  );
  useEffect(() => () => {
    for (const preview of graphicPreviews) {
      if (preview.url) URL.revokeObjectURL(preview.url);
    }
  }, [graphicPreviews]);
  const tokens = useMemo(() => deriveTokens(state), [state]);
  const set = <K extends keyof BuilderState>(key: K, value: BuilderState[K]) =>
    setState((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    if (mode !== 'edit' || !system) return undefined;
    let cancelled = false;
    setLoading(true);
    void fetchDesignSystem(system.id, workspaceContext)
      .then((detail) => {
        if (cancelled) return;
        if (detail?.body) {
          setState(parseBuilderState(detail.body, {
            name: system.title,
            description: system.summary ?? '',
          }));
          setSpecs(parseSpecDocs(detail.body));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    void fetchDesignSystemFiles(system.id, workspaceContext).then((files) => {
      if (cancelled) return;
      setExistingGraphics(
        files
          .filter((file) => file.kind !== 'folder' && file.path.startsWith('assets/') && GRAPHIC_FILE_RE.test(file.path))
          .map((file) => file.path),
      );
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, system?.id]);

  function addGraphicFiles(list: FileList | null) {
    if (!list) return;
    const picked = [...list];
    const accepted = picked.filter((file) => GRAPHIC_FILE_RE.test(file.name) && file.size <= MAX_GRAPHIC_BYTES);
    setImportNote(accepted.length < picked.length ? '部分文件未导入：仅支持 5MB 以内的 SVG / PNG / JPG / GIF / WebP 图片。' : null);
    setGraphics((prev) => {
      const names = new Set(prev.map((file) => file.name));
      return [...prev, ...accepted.filter((file) => !names.has(file.name))];
    });
  }

  async function addSpecFiles(list: FileList | null) {
    if (!list) return;
    const picked = [...list];
    const accepted = picked.filter((file) => SPEC_FILE_RE.test(file.name) && file.size <= MAX_SPEC_BYTES);
    setImportNote(accepted.length < picked.length ? '部分文件未导入：仅支持 512KB 以内的 Markdown（.md）文件。' : null);
    const docs = await Promise.all(accepted.map(async (file) => ({ name: file.name, content: await file.text() })));
    setSpecs((prev) => {
      const byName = new Map(prev.map((doc) => [doc.name, doc]));
      for (const doc of docs) byName.set(doc.name, doc);
      return [...byName.values()];
    });
  }

  /** Icons / images go into the system's `assets/` through its workspace
   *  project — the same path agent-written assets take to the canonical copy. */
  async function uploadGraphics(designSystemId: string): Promise<boolean> {
    if (graphics.length === 0) return true;
    const workspace = await ensureDesignSystemWorkspace(designSystemId, workspaceContext);
    if (!workspace) return false;
    const result = await uploadProjectFiles(workspace.project.id, graphics, GRAPHICS_DIR, workspaceContext);
    if (result.uploaded.length === 0) return false;
    const synced = await syncDesignSystemAssetsFromWorkspace(designSystemId, workspaceContext);
    if (!synced) return false;
    return result.failed.length === 0;
  }

  const canSave = state.name.trim().length > 0 && !saving && !loading;

  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const body = appendSpecDocs(buildDesignMd(state), specs);
      const title = state.name.trim();
      const summary = state.description.trim() || undefined;
      const existingId = mode === 'edit' && system ? system.id : savedId;
      if (existingId) {
        const updated = await updateDesignSystemDraft(existingId, { title, summary, body }, workspaceContext);
        if (!updated) throw new Error('保存失败，请稍后重试。');
        if (!(await uploadGraphics(updated.id))) {
          if (mode !== 'edit') setSavedId(updated.id);
          throw new Error('设计体系已保存，但图形素材上传失败，请重试。');
        }
        setGraphics([]);
        await onSystemsRefresh?.();
        if (mode === 'edit') onSaved?.(updated.id);
        else onCreated?.(updated.id);
      } else {
        const created = await createDesignSystemDraft({
          title,
          summary,
          category: 'Custom',
          surface: 'web',
          status: 'published',
          artifactMode: 'generated',
          body,
        }, workspaceContext);
        if (!created) throw new Error('创建失败，请稍后重试。');
        if (!(await uploadGraphics(created.id))) {
          setSavedId(created.id);
          await onSystemsRefresh?.();
          throw new Error('设计体系已创建，但图形素材上传失败，请重试。');
        }
        setGraphics([]);
        await onSystemsRefresh?.();
        onCreated?.(created.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function importFromWebsite() {
    const url = importUrl.trim();
    if (!url || importing) return;
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    setImporting(true);
    setError(null);
    try {
      const result = await brandExtract.run(normalized, {
        description: state.description.trim(),
        throwOnError: true,
        workspaceContext,
      });
      if (!result) throw new Error(brandExtract.state.error ?? '导入失败，请检查网址后重试。');
      const project = (await getProject(result.projectId, workspaceContext).catch(() => null)) ?? undefined;
      void onSystemsRefresh?.();
      onImported?.(result.projectId, project, result.conversationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  }

  const title = mode === 'edit' ? '编辑设计体系' : '新建设计体系';

  return (
    <div className="pdb" data-testid="pd-ds-builder">
      <header className="pdb-top">
        <button type="button" className="pd-icon-btn" aria-label="返回" title="返回" onClick={onBack}>
          <Icon name="arrow-left" size={16} />
        </button>
        <div className="pdb-top__titles">
          <h1 className="pdb-top__title">{title}</h1>
          <p className="pdb-top__sub">调整颜色、字体、圆角与密度，导入图形与规范，右侧实时预览设计体系效果。</p>
        </div>
        <span className="pdb-top__spacer" />
        {error ? <span className="pdb-top__error" role="alert">{error}</span> : null}
        <button type="button" className="pd-btn" onClick={onBack} disabled={saving}>取消</button>
        <button
          type="button"
          className="pd-btn pd-btn--primary"
          disabled={!canSave}
          data-testid="pdb-save"
          onClick={() => void save()}
          title={state.name.trim() ? undefined : '请先填写设计体系名称'}
        >
          {saving ? '保存中…' : mode === 'edit' ? '保存修改' : '创建设计体系'}
        </button>
      </header>

      <div className="pdb-body">
        <aside className="pdb-panel" aria-busy={loading || undefined}>
          <Section title="基本信息">
            <Field label="名称">
              <input
                className="pdb-text-input"
                value={state.name}
                maxLength={60}
                placeholder="例如：泊松企业后台设计体系"
                data-testid="pdb-name"
                onChange={(event) => set('name', event.target.value)}
              />
            </Field>
            <Field label="描述" hint="适用场景、品牌气质">
              <textarea
                className="pdb-text-input pdb-textarea"
                value={state.description}
                maxLength={300}
                rows={3}
                placeholder="例如：面向 B 端运营后台，专业、清爽、信息密度适中。"
                onChange={(event) => set('description', event.target.value)}
              />
            </Field>
          </Section>

          <Section title="快速开始">
            <div className="pdb-presets">
              {BUILDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="pdb-preset"
                  onClick={() => setState((prev) => ({ ...prev, ...preset.patch, secondary: null, tertiary: null }))}
                >
                  <span
                    className="pdb-preset__dot"
                    style={{ background: preset.patch.primary, boxShadow: preset.patch.mode === 'dark' ? '0 0 0 3px #1f2937' : undefined }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
          </Section>

          <Section title="颜色">
            <Field label="颜色模式">
              <Segmented
                value={state.mode}
                options={[{ value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }]}
                onChange={(value) => set('mode', value)}
                testId="pdb-mode"
              />
            </Field>
            <Field label="主色">
              <div className="pdb-swatch-row">
                {PRIMARY_SWATCHES.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`pdb-swatch-btn${normalizeHex(state.primary) === color ? ' is-active' : ''}`}
                    style={{ background: color }}
                    aria-label={color}
                    title={color.toUpperCase()}
                    onClick={() => set('primary', color)}
                  />
                ))}
              </div>
              <ColorInput value={tokens.primary} onChange={(hex) => set('primary', hex)} testId="pdb-primary" />
            </Field>
            <Field label="配色风格" hint="决定辅助色与点缀色">
              <Segmented
                value={state.paletteStyle}
                options={[
                  { value: 'tonal', label: '标准' },
                  { value: 'vibrant', label: '鲜明' },
                  { value: 'muted', label: '柔和' },
                  { value: 'mono', label: '单色' },
                ]}
                onChange={(value) => setState((prev) => ({ ...prev, paletteStyle: value, secondary: null, tertiary: null }))}
              />
            </Field>
            <div className="pdb-two">
              <Field label="辅助色" hint={state.secondary ? '自定义' : '自动'}>
                <ColorInput value={tokens.secondary} onChange={(hex) => set('secondary', hex)} />
              </Field>
              <Field label="点缀色" hint={state.tertiary ? '自定义' : '自动'}>
                <ColorInput value={tokens.tertiary} onChange={(hex) => set('tertiary', hex)} />
              </Field>
            </div>
            {state.secondary || state.tertiary ? (
              <button
                type="button"
                className="pdb-link-btn"
                onClick={() => setState((prev) => ({ ...prev, secondary: null, tertiary: null }))}
              >
                恢复自动配色
              </button>
            ) : null}
            <Field label="中性色调">
              <Segmented
                value={state.neutral}
                options={[
                  { value: 'cool', label: '冷灰' },
                  { value: 'neutral', label: '中性' },
                  { value: 'warm', label: '暖灰' },
                ]}
                onChange={(value) => set('neutral', value)}
              />
            </Field>
          </Section>

          <Section title="字体">
            <Field label="标题字体">
              <select
                className="pdb-text-input pdb-select"
                value={state.headingFont}
                onChange={(event) => set('headingFont', event.target.value as BuilderState['headingFont'])}
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </Field>
            <Field label="正文字体">
              <select
                className="pdb-text-input pdb-select"
                value={state.bodyFont}
                onChange={(event) => set('bodyFont', event.target.value as BuilderState['bodyFont'])}
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </Field>
            <Field label="基础字号">
              <Segmented
                value={state.baseSize}
                options={[{ value: 14, label: '14px' }, { value: 15, label: '15px' }, { value: 16, label: '16px' }]}
                onChange={(value) => set('baseSize', value)}
              />
            </Field>
          </Section>

          <Section title="形状与间距">
            <Field label="圆角">
              <Segmented
                value={state.radius}
                options={[
                  { value: 'none', label: '直角' },
                  { value: 'sm', label: '小' },
                  { value: 'md', label: '中' },
                  { value: 'lg', label: '大' },
                  { value: 'full', label: '全圆' },
                ]}
                onChange={(value) => set('radius', value)}
                testId="pdb-radius"
              />
            </Field>
            <Field label="密度">
              <Segmented
                value={state.density}
                options={[
                  { value: 'compact', label: '紧凑' },
                  { value: 'comfortable', label: '标准' },
                  { value: 'spacious', label: '宽松' },
                ]}
                onChange={(value) => set('density', value)}
              />
            </Field>
            <Field label="层次">
              <Segmented
                value={state.elevation}
                options={[
                  { value: 'flat', label: '扁平' },
                  { value: 'soft', label: '柔和' },
                  { value: 'raised', label: '立体' },
                ]}
                onChange={(value) => set('elevation', value)}
              />
            </Field>
          </Section>

          <Section title="图形">
            <p className="pdb-note">导入图标与图片素材（SVG / PNG / JPG / GIF / WebP），保存后写入设计体系的 assets 目录。</p>
            <input
              ref={graphicsInputRef}
              type="file"
              accept=".svg,.png,.jpg,.jpeg,.gif,.webp,.avif,image/*"
              multiple
              hidden
              data-testid="pdb-graphics-input"
              onChange={(event) => {
                addGraphicFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <button type="button" className="pd-btn pdb-import-btn" onClick={() => graphicsInputRef.current?.click()}>
              <RemixIcon name="image-add-line" size={15} />
              导入图标 / 图片
            </button>
            {graphicPreviews.length > 0 || existingGraphics.length > 0 ? (
              <div className="pdb-assets" data-testid="pdb-graphics">
                {existingGraphics.map((path) => (
                  <div key={path} className="pdb-asset is-saved" title={path}>
                    <img src={system ? designSystemStaticUrl(system.id, path, workspaceContext) : ''} alt="" />
                    <span>{path.split('/').pop()}</span>
                  </div>
                ))}
                {graphicPreviews.map(({ file, url }) => (
                  <div key={file.name} className="pdb-asset" title={file.name}>
                    {url ? <img src={url} alt="" /> : null}
                    <span>{file.name}</span>
                    <button
                      type="button"
                      className="pdb-asset__remove"
                      aria-label={`移除 ${file.name}`}
                      onClick={() => setGraphics((prev) => prev.filter((item) => item !== file))}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </Section>

          <Section title="规范">
            <p className="pdb-note">导入设计规范 Markdown 文件（.md），内容会写入 DESIGN.md 的「设计规范」章节，生成设计时一并遵循。</p>
            <input
              ref={specsInputRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              multiple
              hidden
              data-testid="pdb-specs-input"
              onChange={(event) => {
                void addSpecFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <button type="button" className="pd-btn pdb-import-btn" onClick={() => specsInputRef.current?.click()}>
              <RemixIcon name="upload-2-line" size={15} />
              导入规范文件
            </button>
            {specs.length > 0 ? (
              <ul className="pdb-specs" data-testid="pdb-specs">
                {specs.map((spec) => (
                  <li key={spec.name} className="pdb-spec">
                    <RemixIcon name="file-text-line" size={14} />
                    <span title={spec.name}>{spec.name}</span>
                    <span className="pdb-spec__size">{Math.max(1, Math.round(spec.content.length / 1024))} KB</span>
                    <button
                      type="button"
                      className="pdb-asset__remove"
                      aria-label={`移除 ${spec.name}`}
                      onClick={() => setSpecs((prev) => prev.filter((item) => item.name !== spec.name))}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {importNote ? <p className="pdb-note pdb-note--warn" role="status">{importNote}</p> : null}
          </Section>

          {mode === 'create' && onImported ? (
            <Section title="从网站导入">
              <p className="pdb-note">输入网址，自动提取网站的颜色、字体与组件风格，生成设计体系。</p>
              <div className="pdb-import">
                <input
                  className="pdb-text-input"
                  value={importUrl}
                  placeholder="https://example.com"
                  data-testid="pdb-import-url"
                  onChange={(event) => setImportUrl(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void importFromWebsite();
                    }
                  }}
                />
                <button
                  type="button"
                  className="pd-btn"
                  disabled={!importUrl.trim() || importing}
                  onClick={() => void importFromWebsite()}
                >
                  {importing ? '导入中…' : '导入'}
                </button>
              </div>
            </Section>
          ) : null}
        </aside>

        <main className="pdb-canvas">
          {loading ? (
            <div className="pdb-loading">正在读取设计体系…</div>
          ) : (
            <LivePreview state={state} tokens={tokens} />
          )}
        </main>
      </div>
    </div>
  );
}
