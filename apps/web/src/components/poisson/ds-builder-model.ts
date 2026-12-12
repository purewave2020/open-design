/**
 * PoissonDesign visual design-system builder — the model.
 *
 * A handful of Stitch-style knobs (mode, seed colour, palette style, fonts,
 * roundness, density, elevation) derive a full token set; the token set
 * renders the live preview and is written out as a DESIGN.md the daemon
 * already knows how to turn into a design system (colour list in the
 * `- **Name:** \`#hex\`` form its swatch extractor reads). The knob values ride
 * along in an HTML comment so a later edit reopens the builder where it was.
 */

export type BuilderMode = 'light' | 'dark';
export type PaletteStyle = 'tonal' | 'vibrant' | 'muted' | 'mono';
export type NeutralTone = 'cool' | 'neutral' | 'warm';
export type RadiusId = 'none' | 'sm' | 'md' | 'lg' | 'full';
export type DensityId = 'compact' | 'comfortable' | 'spacious';
export type ElevationId = 'flat' | 'soft' | 'raised';
export type FontId =
  | 'system'
  | 'noto-sans'
  | 'inter'
  | 'roboto'
  | 'dm-sans'
  | 'manrope'
  | 'noto-serif'
  | 'playfair';

export interface BuilderState {
  name: string;
  description: string;
  mode: BuilderMode;
  primary: string;
  paletteStyle: PaletteStyle;
  /** null = derived from the primary + palette style. */
  secondary: string | null;
  tertiary: string | null;
  neutral: NeutralTone;
  headingFont: FontId;
  bodyFont: FontId;
  baseSize: 14 | 15 | 16;
  radius: RadiusId;
  density: DensityId;
  elevation: ElevationId;
}

export const DEFAULT_BUILDER_STATE: BuilderState = {
  name: '',
  description: '',
  mode: 'light',
  primary: '#00b0b0',
  paletteStyle: 'tonal',
  secondary: null,
  tertiary: null,
  neutral: 'cool',
  headingFont: 'system',
  bodyFont: 'system',
  baseSize: 14,
  radius: 'md',
  density: 'comfortable',
  elevation: 'soft',
};

export const FONT_OPTIONS: Array<{ id: FontId; label: string; stack: string }> = [
  { id: 'system', label: '系统默认（苹方 / 微软雅黑）', stack: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif' },
  { id: 'noto-sans', label: '思源黑体 Noto Sans SC', stack: '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif' },
  { id: 'inter', label: 'Inter', stack: 'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { id: 'roboto', label: 'Roboto', stack: 'Roboto, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { id: 'dm-sans', label: 'DM Sans', stack: '"DM Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { id: 'manrope', label: 'Manrope', stack: 'Manrope, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif' },
  { id: 'noto-serif', label: '思源宋体 Noto Serif SC', stack: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", SimSun, serif' },
  { id: 'playfair', label: 'Playfair Display', stack: '"Playfair Display", "Noto Serif SC", "Songti SC", Georgia, serif' },
];

export const RADIUS_PX: Record<RadiusId, number> = { none: 0, sm: 4, md: 8, lg: 12, full: 999 };
export const DENSITY: Record<DensityId, { control: number; pad: number; gap: number }> = {
  compact: { control: 32, pad: 12, gap: 8 },
  comfortable: { control: 36, pad: 16, gap: 12 },
  spacious: { control: 44, pad: 20, gap: 16 },
};
export const ELEVATION: Record<ElevationId, string> = {
  flat: 'none',
  soft: '0 1px 2px rgba(16, 24, 40, 0.05), 0 2px 8px rgba(16, 24, 40, 0.06)',
  raised: '0 4px 12px rgba(16, 24, 40, 0.08), 0 16px 32px rgba(16, 24, 40, 0.10)',
};

export const PRIMARY_SWATCHES = [
  '#00b0b0', '#1677ff', '#2f54eb', '#722ed1', '#eb2f96',
  '#f5222d', '#fa8c16', '#fadb14', '#52c41a', '#13c2c2', '#262626',
];

export interface BuilderPreset {
  id: string;
  label: string;
  patch: Partial<BuilderState>;
}

export const BUILDER_PRESETS: BuilderPreset[] = [
  { id: 'poisson', label: '泊松青', patch: { primary: '#00b0b0', paletteStyle: 'tonal', neutral: 'cool', radius: 'md', mode: 'light', headingFont: 'system', bodyFont: 'system', elevation: 'soft' } },
  { id: 'tech', label: '科技蓝', patch: { primary: '#1677ff', paletteStyle: 'tonal', neutral: 'cool', radius: 'sm', mode: 'light', headingFont: 'inter', bodyFont: 'inter', elevation: 'soft' } },
  { id: 'vivid', label: '活力橙', patch: { primary: '#fa6d1e', paletteStyle: 'vibrant', neutral: 'warm', radius: 'lg', mode: 'light', headingFont: 'dm-sans', bodyFont: 'system', elevation: 'raised' } },
  { id: 'elegant', label: '优雅紫', patch: { primary: '#7c3aed', paletteStyle: 'muted', neutral: 'neutral', radius: 'lg', mode: 'light', headingFont: 'playfair', bodyFont: 'noto-sans', elevation: 'soft' } },
  { id: 'forest', label: '森林绿', patch: { primary: '#2f9e55', paletteStyle: 'tonal', neutral: 'warm', radius: 'md', mode: 'light', headingFont: 'manrope', bodyFont: 'system', elevation: 'flat' } },
  { id: 'night', label: '暗夜极客', patch: { primary: '#22d3ee', paletteStyle: 'vibrant', neutral: 'cool', radius: 'sm', mode: 'dark', headingFont: 'inter', bodyFont: 'inter', elevation: 'raised' } },
  { id: 'mono', label: '极简黑白', patch: { primary: '#1f1f1f', paletteStyle: 'mono', neutral: 'neutral', radius: 'none', mode: 'light', headingFont: 'noto-serif', bodyFont: 'noto-sans', elevation: 'flat' } },
];

/* ---------------- colour math ---------------- */

export function normalizeHex(input: string, fallback = '#00b0b0'): string {
  const raw = (input ?? '').trim().replace(/^#?/, '#');
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw.slice(1).split('').map((c) => c + c).join('')}`.toLowerCase();
  }
  return fallback;
}

export function isHex(input: string): boolean {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test((input ?? '').trim());
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex);
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function hexToHsl(hex: string): [number, number, number] {
  const [r0, g0, b0] = hexToRgb(hex);
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let rgb: [number, number, number];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return rgbToHex((rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255);
}

export function mixHex(a: string, b: string, weightOfB: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const t = Math.max(0, Math.min(1, weightOfB));
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

function relativeLuminance(hex: string): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function readableOn(bg: string): string {
  return contrastRatio(bg, '#ffffff') >= 3 ? '#ffffff' : '#141414';
}

/* ---------------- tokens ---------------- */

export interface BuilderTokens {
  primary: string;
  primaryHover: string;
  primarySoft: string;
  onPrimary: string;
  secondary: string;
  tertiary: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  foreground: string;
  muted: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  radius: number;
  radiusCard: number;
  control: number;
  pad: number;
  gap: number;
  shadow: string;
  headingStack: string;
  bodyStack: string;
  headingLabel: string;
  bodyLabel: string;
  baseSize: number;
}

export function autoSecondary(primary: string, style: PaletteStyle): string {
  const [h, s, l] = hexToHsl(primary);
  switch (style) {
    case 'vibrant':
      return hslToHex(h + 150, Math.max(0.6, s), Math.min(0.55, Math.max(0.45, l)));
    case 'muted':
      return hslToHex(h + 35, s * 0.35, 0.55);
    case 'mono':
      return hslToHex(h, Math.min(0.12, s), 0.42);
    default:
      return hslToHex(h + 35, s * 0.6, Math.min(0.6, Math.max(0.4, l)));
  }
}

export function autoTertiary(primary: string, style: PaletteStyle): string {
  const [h, s, l] = hexToHsl(primary);
  switch (style) {
    case 'vibrant':
      return hslToHex(h - 60, Math.max(0.65, s), 0.56);
    case 'muted':
      return hslToHex(h - 40, s * 0.3, 0.62);
    case 'mono':
      return hslToHex(h, Math.min(0.08, s), 0.62);
    default:
      return hslToHex(h - 45, s * 0.5, Math.min(0.62, Math.max(0.45, l + 0.05)));
  }
}

export function deriveTokens(state: BuilderState): BuilderTokens {
  const primary = normalizeHex(state.primary);
  const [ph, ps] = hexToHsl(primary);
  const neutralHue = state.neutral === 'cool' ? 215 : state.neutral === 'warm' ? 32 : ph;
  const neutralSat = state.neutral === 'neutral' ? 0.04 : 0.12;
  const dark = state.mode === 'dark';
  const background = dark ? hslToHex(neutralHue, neutralSat + 0.06, 0.07) : '#ffffff';
  const surface = dark ? hslToHex(neutralHue, neutralSat + 0.05, 0.11) : hslToHex(neutralHue, neutralSat + 0.18, 0.985);
  const surfaceAlt = dark ? hslToHex(neutralHue, neutralSat + 0.04, 0.15) : hslToHex(neutralHue, neutralSat + 0.12, 0.96);
  const border = dark ? hslToHex(neutralHue, neutralSat, 0.22) : hslToHex(neutralHue, neutralSat + 0.06, 0.9);
  const foreground = dark ? hslToHex(neutralHue, neutralSat, 0.94) : hslToHex(neutralHue, neutralSat + 0.1, 0.13);
  const muted = dark ? hslToHex(neutralHue, neutralSat, 0.66) : hslToHex(neutralHue, neutralSat, 0.45);
  const [, , pl] = hexToHsl(primary);
  const primaryHover = dark
    ? hslToHex(ph, ps, Math.min(0.85, pl + 0.08))
    : hslToHex(ph, ps, Math.max(0.12, pl - 0.07));
  const primarySoft = mixHex(primary, background, dark ? 0.8 : 0.9);
  const density = DENSITY[state.density];
  const radius = RADIUS_PX[state.radius];
  const heading = FONT_OPTIONS.find((f) => f.id === state.headingFont) ?? FONT_OPTIONS[0]!;
  const body = FONT_OPTIONS.find((f) => f.id === state.bodyFont) ?? FONT_OPTIONS[0]!;
  return {
    primary,
    primaryHover,
    primarySoft,
    onPrimary: readableOn(primary),
    secondary: state.secondary ? normalizeHex(state.secondary) : autoSecondary(primary, state.paletteStyle),
    tertiary: state.tertiary ? normalizeHex(state.tertiary) : autoTertiary(primary, state.paletteStyle),
    background,
    surface,
    surfaceAlt,
    border,
    foreground,
    muted,
    success: dark ? '#34d399' : '#16a34a',
    warning: dark ? '#fbbf24' : '#d97706',
    danger: dark ? '#f87171' : '#e5484d',
    info: dark ? '#60a5fa' : '#2563eb',
    radius,
    radiusCard: state.radius === 'full' ? 20 : Math.min(16, radius + (radius > 0 ? 4 : 0)),
    control: density.control,
    pad: density.pad,
    gap: density.gap,
    shadow: dark && state.elevation !== 'flat'
      ? '0 1px 2px rgba(0,0,0,0.4), 0 8px 24px rgba(0,0,0,0.35)'
      : ELEVATION[state.elevation],
    headingStack: heading.stack,
    bodyStack: body.stack,
    headingLabel: heading.label,
    bodyLabel: body.label,
    baseSize: state.baseSize,
  };
}

/* ---------------- DESIGN.md ---------------- */

const BUILDER_MARKER_RE = /<!--\s*poisson-ds-builder:v1\s+(\{[\s\S]*?\})\s*-->/;

const MODE_LABEL: Record<BuilderMode, string> = { light: '浅色 Light', dark: '深色 Dark' };
const STYLE_LABEL: Record<PaletteStyle, string> = { tonal: '标准（同色系协调）', vibrant: '鲜明（高饱和对比）', muted: '柔和（低饱和）', mono: '单色（黑白灰 + 主色）' };
const RADIUS_LABEL: Record<RadiusId, string> = { none: '直角', sm: '小圆角', md: '中圆角', lg: '大圆角', full: '全圆角（胶囊）' };
const DENSITY_LABEL: Record<DensityId, string> = { compact: '紧凑', comfortable: '标准', spacious: '宽松' };
const ELEVATION_LABEL: Record<ElevationId, string> = { flat: '扁平（无阴影，以描边分层）', soft: '柔和（轻阴影）', raised: '立体（明显投影）' };

export function buildDesignMd(state: BuilderState): string {
  const t = deriveTokens(state);
  const name = state.name.trim() || '未命名设计体系';
  const description = state.description.trim()
    || `使用 PoissonDesign 可视化构建的${state.mode === 'dark' ? '深色' : '浅色'}设计体系，主色 ${t.primary.toUpperCase()}。`;
  const controlRadius = state.radius === 'full' ? '999px（胶囊）' : `${t.radius}px`;
  const snapshot = JSON.stringify({ ...state, name, description: state.description.trim() });
  return `# ${name}

> Category: Custom
> Surface: web

${description}

## 1. Visual Theme & Atmosphere

- 颜色模式：${MODE_LABEL[state.mode]}
- 配色风格：${STYLE_LABEL[state.paletteStyle]}
- 形状：${RADIUS_LABEL[state.radius]}；密度：${DENSITY_LABEL[state.density]}；层次：${ELEVATION_LABEL[state.elevation]}
- 整体气质：以主色 ${t.primary.toUpperCase()} 作为唯一强调色，大面积使用 ${state.mode === 'dark' ? '深色' : '白色 / 浅灰'}背景与清晰的文字层级，信息密度${DENSITY_LABEL[state.density]}，界面干净克制。

## 2. Color

- **Primary:** \`${t.primary}\` — 品牌主色：主要按钮、链接、选中态、焦点环
- **Primary Hover:** \`${t.primaryHover}\` — 主色悬停 / 按下态
- **Primary Soft:** \`${t.primarySoft}\` — 主色浅底：选中行、标签、提示背景
- **On Primary:** \`${t.onPrimary}\` — 主色上的文字与图标
- **Secondary:** \`${t.secondary}\` — 辅助色：次要强调、图表第二序列
- **Tertiary:** \`${t.tertiary}\` — 点缀色：少量高亮、插画、图表第三序列
- **Background:** \`${t.background}\` — 页面背景
- **Surface:** \`${t.surface}\` — 卡片、面板、弹层
- **Surface Alt:** \`${t.surfaceAlt}\` — 次级填充：输入框底、表格斑马纹、分组背景
- **Border:** \`${t.border}\` — 分割线与控件描边
- **Foreground:** \`${t.foreground}\` — 标题与正文文字
- **Muted Text:** \`${t.muted}\` — 次要文字、说明、占位符
- **Success:** \`${t.success}\` — 成功状态
- **Warning:** \`${t.warning}\` — 警告状态
- **Danger:** \`${t.danger}\` — 错误 / 危险操作
- **Info:** \`${t.info}\` — 信息提示

规则：主色只用于可交互元素和关键强调，单屏主色面积不超过 10%；正文文字与背景对比度不低于 4.5:1。

## 3. Typography

- 标题字体：${t.headingLabel} — \`${t.headingStack}\`
- 正文字体：${t.bodyLabel} — \`${t.bodyStack}\`
- 基础字号：${t.baseSize}px，正文行高 1.6

| 角色 | 字号 | 字重 | 行高 |
| --- | --- | --- | --- |
| Display | ${t.baseSize + 22}px | 700 | 1.2 |
| H1 | ${t.baseSize + 14}px | 600 | 1.3 |
| H2 | ${t.baseSize + 8}px | 600 | 1.35 |
| H3 | ${t.baseSize + 4}px | 600 | 1.4 |
| Body | ${t.baseSize}px | 400 | 1.6 |
| Caption | ${t.baseSize - 2}px | 400 | 1.5 |

## 4. Spacing & Shape

- 基础单位 4px，间距刻度：4 / 8 / 12 / 16 / 24 / 32 / 48
- 密度：${DENSITY_LABEL[state.density]} — 控件高度 ${t.control}px，卡片内边距 ${t.pad}px，元素间距 ${t.gap}px
- 圆角：按钮与输入框 ${controlRadius}，卡片与弹层 ${t.radiusCard}px
- 阴影：${ELEVATION_LABEL[state.elevation]} — \`${t.shadow}\`

## 5. Layout & Composition

- 桌面端 12 栏栅格，内容最大宽度 1200px，页面左右留白 24–32px；移动端单栏，左右留白 16px
- 信息按「标题 → 关键数据 → 明细」组织，同一层级的卡片等高对齐
- 导航与主要操作位置固定，危险操作与主要操作分开放置

## 6. Components

- 按钮：主要按钮使用 Primary 填充 + On Primary 文字；次要按钮使用 Surface Alt 填充；描边按钮使用 Border 描边；文字按钮使用 Primary 文字。高度 ${t.control}px，圆角 ${controlRadius}
- 输入框：高度 ${t.control}px，Surface 背景 + Border 描边，聚焦时 Primary 描边并带 3px 的 Primary Soft 光圈
- 卡片：Surface 背景、Border 描边、圆角 ${t.radiusCard}px、内边距 ${t.pad}px，阴影见上
- 标签 / 徽标：状态色文字 + 同色 10% 浅底，圆角与按钮一致
- 表格：表头 Surface Alt 背景，行高不低于 ${t.control + 8}px，悬停行使用 Primary Soft
- 开关 / 复选框 / 单选：选中态使用 Primary

## 7. Motion & Interaction

- 过渡时长 120–200ms，缓动 ease-out；尊重 prefers-reduced-motion
- 悬停加深一级，按下再加深一级；焦点环始终可见

## 8. Voice & Brand

- 文案简洁、直接、友好，使用动词开头的操作文案（如「创建」「保存」「导出」）
- 数字与单位之间保留空格，中英文之间保留空格

## 9. Anti-patterns

- 不要在同一屏使用多于一个高饱和强调色
- 不要使用与上述刻度不一致的圆角、间距和字号
- 不要用纯黑 #000000 作为正文颜色，不要使用低于 4.5:1 对比度的文字

## Design Tokens

\`\`\`css
:root {
  --color-primary: ${t.primary};
  --color-primary-hover: ${t.primaryHover};
  --color-primary-soft: ${t.primarySoft};
  --color-on-primary: ${t.onPrimary};
  --color-secondary: ${t.secondary};
  --color-tertiary: ${t.tertiary};
  --color-background: ${t.background};
  --color-surface: ${t.surface};
  --color-surface-alt: ${t.surfaceAlt};
  --color-border: ${t.border};
  --color-foreground: ${t.foreground};
  --color-muted: ${t.muted};
  --color-success: ${t.success};
  --color-warning: ${t.warning};
  --color-danger: ${t.danger};
  --color-info: ${t.info};
  --font-heading: ${t.headingStack};
  --font-body: ${t.bodyStack};
  --font-size-base: ${t.baseSize}px;
  --radius-control: ${state.radius === 'full' ? 999 : t.radius}px;
  --radius-card: ${t.radiusCard}px;
  --control-height: ${t.control}px;
  --space-card: ${t.pad}px;
  --space-gap: ${t.gap}px;
  --shadow-card: ${t.shadow};
}
\`\`\`

<!-- poisson-ds-builder:v1 ${snapshot} -->
`;
}

/** Restore builder knobs from a DESIGN.md written by this builder, or make a
 *  best guess from any other DESIGN.md (primary / background colours). */
export function parseBuilderState(
  body: string,
  fallback: { name?: string; description?: string } = {},
): BuilderState {
  const marker = BUILDER_MARKER_RE.exec(body ?? '');
  if (marker?.[1]) {
    try {
      const parsed = JSON.parse(marker[1]) as Partial<BuilderState>;
      return {
        ...DEFAULT_BUILDER_STATE,
        ...parsed,
        name: fallback.name ?? parsed.name ?? '',
        description: parsed.description ?? fallback.description ?? '',
      };
    } catch {
      // fall through to the heuristic read
    }
  }
  const find = (label: string): string | null => {
    const re = new RegExp(`${label}[^\\n#]{0,40}?(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\\b`, 'i');
    const m = re.exec(body ?? '');
    return m?.[1] ? normalizeHex(m[1]) : null;
  };
  const primary = find('primary') ?? find('brand') ?? find('accent') ?? DEFAULT_BUILDER_STATE.primary;
  const background = find('background') ?? find('canvas');
  const mode: BuilderMode = background && relativeLuminance(background) < 0.2 ? 'dark' : 'light';
  return {
    ...DEFAULT_BUILDER_STATE,
    name: fallback.name ?? '',
    description: fallback.description ?? '',
    primary,
    mode,
  };
}

export function hasBuilderMarker(body: string): boolean {
  return BUILDER_MARKER_RE.test(body ?? '');
}

/* ---------------- imported spec documents (问题文档 #6) ---------------- */

/** A design spec (Markdown) imported into the visual builder. */
export interface SpecDoc {
  name: string;
  content: string;
}

const SPECS_START = '<!-- poisson-ds-specs:start -->';
const SPECS_END = '<!-- poisson-ds-specs:end -->';
const SPECS_BLOCK_RE = /<!-- poisson-ds-specs:start -->[\s\S]*?<!-- poisson-ds-specs:end -->\n?/;
const SPEC_DOC_RE = /<!-- poisson-ds-spec:(.+?) -->\n([\s\S]*?)\n<!-- poisson-ds-spec-end -->/g;

function cleanSpecName(name: string): string {
  return name.replace(/-->/g, '').replace(/[\r\n]+/g, ' ').trim() || 'spec.md';
}

/**
 * Appends the imported specs to a DESIGN.md as their own section, so agents
 * read them with the rest of the system, inside markers the builder can lift
 * back out when the system is edited again.
 */
export function appendSpecDocs(designMd: string, specs: readonly SpecDoc[]): string {
  const base = designMd.replace(SPECS_BLOCK_RE, '').replace(/\s+$/, '');
  const docs = specs.filter((spec) => spec.content.trim().length > 0);
  if (docs.length === 0) return `${base}\n`;
  const body = docs
    .map((spec) => `<!-- poisson-ds-spec:${cleanSpecName(spec.name)} -->\n${spec.content.replace(/<!-- poisson-ds-spec-end -->/g, '').trim()}\n<!-- poisson-ds-spec-end -->`)
    .join('\n\n');
  return `${base}\n\n${SPECS_START}\n## 9. 设计规范（导入）\n\n${body}\n${SPECS_END}\n`;
}

/** The specs a DESIGN.md carries from an earlier import (newest write wins). */
export function parseSpecDocs(body: string | null | undefined): SpecDoc[] {
  const block = SPECS_BLOCK_RE.exec(body ?? '')?.[0];
  if (!block) return [];
  const docs: SpecDoc[] = [];
  SPEC_DOC_RE.lastIndex = 0;
  for (let match = SPEC_DOC_RE.exec(block); match; match = SPEC_DOC_RE.exec(block)) {
    docs.push({ name: match[1]!.trim(), content: match[2]! });
  }
  return docs;
}

/** DESIGN.md without the imported-spec block and the builder's HTML comments. */
export function designMdForReading(body: string | null | undefined): string {
  return (body ?? '').replace(SPECS_BLOCK_RE, '').replace(/<!--[\s\S]*?-->/g, '').trim();
}
