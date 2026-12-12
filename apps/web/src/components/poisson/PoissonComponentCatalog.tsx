/**
 * PoissonDesign design-system detail › 组件 (问题2 #12): a component library
 * drawn in the system's own colours, radii and font, so a system shows more
 * than the files it ships with. The six groups and their representative
 * components:
 *
 *   基础      按钮、图标、文字、链接
 *   布局      栅格、布局容器、间距、分割线
 *   导航      菜单、面包屑、标签页、分页、步骤条
 *   表单录入  输入框、选择器、单选/复选/开关、日期选择、上传、表单
 *   数据展示  表格、列表、卡片、标签、进度条、头像、空状态
 *   反馈      弹窗、抽屉、提示、通知、警告、加载、骨架屏
 *
 * The theme is read from what the system carries: a builder-made system's
 * saved state, else its tokens.css custom properties, else the kit's colours
 * and layout, else neutral defaults.
 */
import { useState, type CSSProperties, type ReactNode } from 'react';
import type { DesignKit } from '../../runtime/design-kit';
import { RemixIcon } from '../RemixIcon';
import { deriveTokens, hasBuilderMarker, parseBuilderState } from './ds-builder-model';

export interface CatalogTheme {
  primary: string;
  onPrimary: string;
  text: string;
  muted: string;
  border: string;
  surface: string;
  subtle: string;
  success: string;
  warning: string;
  danger: string;
  radius: string;
  radiusCard: string;
  font: string;
}

const COLOR_RE = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color)\(.+\))$/i;
const LENGTH_RE = /^\d+(\.\d+)?(px|rem|em)$/i;

function resolveToken(tokens: Map<string, string>, value: string | undefined, depth = 0): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const ref = /^var\(\s*--([a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i.exec(trimmed);
  if (ref && depth < 4) return resolveToken(tokens, tokens.get(ref[1]!.toLowerCase()) ?? ref[2], depth + 1);
  return trimmed;
}

function pickColor(tokens: Map<string, string>, names: string[]): string | undefined {
  for (const name of names) {
    const value = resolveToken(tokens, tokens.get(name));
    if (value && COLOR_RE.test(value)) return value;
  }
  return undefined;
}

function pickLength(tokens: Map<string, string>, names: string[]): string | undefined {
  for (const name of names) {
    const value = resolveToken(tokens, tokens.get(name));
    if (value && LENGTH_RE.test(value)) return value;
  }
  return undefined;
}

function kitColor(kit: DesignKit | null, re: RegExp): string | undefined {
  return kit?.colors.find((color) => re.test(`${color.role} ${color.name}`) && COLOR_RE.test(color.hex))?.hex;
}

function hexRgb(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex.trim());
  if (!match) return null;
  let digits = match[1]!;
  if (digits.length === 3) digits = digits.split('').map((c) => c + c).join('');
  return [parseInt(digits.slice(0, 2), 16), parseInt(digits.slice(2, 4), 16), parseInt(digits.slice(4, 6), 16)];
}

/** HSL saturation, zero for near-white / near-black so greys never win. */
function saturation(hex: string): number {
  const rgb = hexRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  if (max === min || light < 0.12 || light > 0.92) return 0;
  const d = max - min;
  return light > 0.5 ? d / (2 - max - min) : d / (max + min);
}

function readableOn(color: string): string {
  const rgb = hexRgb(color);
  if (!rgb) return '#ffffff';
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05) >= 3 ? '#ffffff' : '#141414';
}

function fontStack(families: string[]): string {
  const quoted = families
    .map((family) => family.trim())
    .filter(Boolean)
    .map((family) => (/^["']/.test(family) || !/\s/.test(family) ? family : `"${family}"`));
  return [...quoted, 'system-ui', 'sans-serif'].join(', ');
}

export function catalogThemeFrom({
  kit,
  tokens,
  body,
  swatches = [],
}: {
  kit: DesignKit | null;
  tokens: Map<string, string>;
  body: string;
  swatches?: string[];
}): CatalogTheme {
  if (hasBuilderMarker(body)) {
    const t = deriveTokens(parseBuilderState(body));
    return {
      primary: t.primary,
      onPrimary: t.onPrimary,
      text: t.foreground,
      muted: t.muted,
      border: t.border,
      surface: t.background,
      subtle: t.surfaceAlt,
      success: t.success,
      warning: t.warning,
      danger: t.danger,
      radius: `${t.radius}px`,
      radiusCard: `${t.radiusCard}px`,
      font: t.bodyStack,
    };
  }
  const vivid = [...(kit?.colors.map((color) => color.hex) ?? []), ...swatches]
    .filter((hex) => hexRgb(hex))
    .sort((a, b) => saturation(b) - saturation(a))[0];
  const primary = pickColor(tokens, ['primary', 'color-primary', 'brand', 'color-brand', 'brand-primary', 'accent', 'color-accent'])
    ?? kitColor(kit, /primary|brand|accent/i)
    ?? (vivid && saturation(vivid) > 0.2 ? vivid : undefined)
    ?? '#1677ff';
  const text = pickColor(tokens, ['fg', 'text', 'foreground', 'color-text', 'text-primary', 'ink', 'fg-1'])
    ?? kitColor(kit, /^(text|foreground|ink)\b/i)
    ?? '#1f2329';
  // Components sit on the system's card surface; its page ground, when it
  // differs, is the subtle fill.
  const surface = pickColor(tokens, ['surface', 'color-surface', 'bg', 'background', 'color-bg', 'bg-1', 'canvas'])
    ?? kitColor(kit, /^(surface|background|canvas)\b/i)
    ?? '#ffffff';
  const ground = pickColor(tokens, ['surface-2', 'bg-subtle', 'surface-alt', 'bg-2', 'surface-muted', 'bg', 'background']);
  const layoutRadius = kit?.layout?.radius?.trim();
  const radius = pickLength(tokens, ['radius', 'radius-md', 'radius-base', 'radius-control', 'radius-sm'])
    ?? (layoutRadius && LENGTH_RE.test(layoutRadius) ? layoutRadius : '6px');
  const bodyFont = kit?.typography.body ?? kit?.typography.display;
  const tokenFont = resolveToken(tokens, tokens.get('font-body') ?? tokens.get('font-sans'));
  return {
    primary,
    onPrimary: readableOn(primary),
    text,
    muted: pickColor(tokens, ['muted', 'text-muted', 'fg-muted', 'text-secondary', 'color-text-secondary', 'fg-2'])
      ?? `color-mix(in srgb, ${text} 55%, ${surface})`,
    border: pickColor(tokens, ['border', 'line', 'color-border', 'border-default', 'divider'])
      ?? kitColor(kit, /border|divider|stroke/i)
      ?? `color-mix(in srgb, ${text} 12%, ${surface})`,
    surface,
    subtle: ground && ground.toLowerCase() !== surface.toLowerCase()
      ? ground
      : `color-mix(in srgb, ${text} 4%, ${surface})`,
    success: pickColor(tokens, ['success', 'color-success', 'green']) ?? '#16a34a',
    warning: pickColor(tokens, ['warning', 'color-warning', 'amber']) ?? '#d97706',
    danger: pickColor(tokens, ['danger', 'error', 'color-danger', 'color-error', 'red']) ?? '#e5484d',
    radius,
    radiusCard: pickLength(tokens, ['radius-lg', 'radius-card', 'radius-xl']) ?? `calc(${radius} + 4px)`,
    font: bodyFont
      ? fontStack([bodyFont.family, ...bodyFont.fallbacks])
      : tokenFont ?? 'system-ui, sans-serif',
  };
}

type CategoryId = 'basic' | 'layout' | 'navigation' | 'form' | 'data' | 'feedback';

interface CatalogItem {
  id: string;
  zh: string;
  en: string;
  demo: (zh: boolean) => ReactNode;
}

const L = (zh: boolean, cn: string, en: string) => (zh ? cn : en);

/* ---------------- specimens ---------------- */

const DAYS = Array.from({ length: 14 }, (_, index) => index + 7);

const CATEGORIES: Array<{ id: CategoryId; zh: string; en: string; items: CatalogItem[] }> = [
  {
    id: 'basic',
    zh: '基础',
    en: 'Basics',
    items: [
      {
        id: 'button',
        zh: '按钮',
        en: 'Buttons',
        demo: (zh) => (
          <div className="pd-cat-wrap">
            <span className="pd-cat-btn is-primary">{L(zh, '主要按钮', 'Primary')}</span>
            <span className="pd-cat-btn">{L(zh, '次要按钮', 'Secondary')}</span>
            <span className="pd-cat-btn is-text">{L(zh, '文字按钮', 'Text')}</span>
            <span className="pd-cat-btn is-primary is-disabled">{L(zh, '禁用', 'Disabled')}</span>
          </div>
        ),
      },
      {
        id: 'icon',
        zh: '图标',
        en: 'Icons',
        demo: () => (
          <div className="pd-cat-wrap">
            <span className="pd-cat-icon is-primary"><RemixIcon name="home-5-line" size={16} /></span>
            <span className="pd-cat-icon"><RemixIcon name="search-line" size={16} /></span>
            <span className="pd-cat-icon"><RemixIcon name="settings-3-line" size={16} /></span>
            <span className="pd-cat-icon"><RemixIcon name="notification-3-line" size={16} /></span>
            <span className="pd-cat-icon"><RemixIcon name="mail-line" size={16} /></span>
            <span className="pd-cat-icon"><RemixIcon name="star-line" size={16} /></span>
          </div>
        ),
      },
      {
        id: 'text',
        zh: '文字',
        en: 'Typography',
        demo: (zh) => (
          <div className="pd-cat-type">
            <b>{L(zh, '标题 Heading', 'Heading')}</b>
            <span>{L(zh, '正文内容，用于段落与说明。', 'Body copy for paragraphs and notes.')}</span>
            <small>{L(zh, '辅助说明文字', 'Caption text')}</small>
          </div>
        ),
      },
      {
        id: 'link',
        zh: '链接',
        en: 'Links',
        demo: (zh) => (
          <div className="pd-cat-col">
            <span className="pd-cat-link">{L(zh, '查看详情', 'View details')}</span>
            <span className="pd-cat-link">
              {L(zh, '外部链接', 'External link')}
              <RemixIcon name="external-link-line" size={12} />
            </span>
            <span className="pd-cat-link is-disabled">{L(zh, '禁用链接', 'Disabled link')}</span>
          </div>
        ),
      },
    ],
  },
  {
    id: 'layout',
    zh: '布局',
    en: 'Layout',
    items: [
      {
        id: 'grid',
        zh: '栅格',
        en: 'Grid',
        demo: () => (
          <div className="pd-cat-grid12">
            <i style={{ gridColumn: 'span 12' }}>12</i>
            <i style={{ gridColumn: 'span 6' }}>6</i>
            <i style={{ gridColumn: 'span 6' }}>6</i>
            <i style={{ gridColumn: 'span 4' }}>4</i>
            <i style={{ gridColumn: 'span 4' }}>4</i>
            <i style={{ gridColumn: 'span 4' }}>4</i>
          </div>
        ),
      },
      {
        id: 'container',
        zh: '布局容器',
        en: 'Containers',
        demo: () => (
          <div className="pd-cat-shell">
            <div className="pd-cat-shell__head" />
            <div className="pd-cat-shell__body">
              <div className="pd-cat-shell__side" />
              <div className="pd-cat-shell__main">
                <i />
                <i />
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'spacing',
        zh: '间距',
        en: 'Spacing',
        demo: () => (
          <div className="pd-cat-space">
            <span><i style={{ width: 4 }} />4</span>
            <span><i style={{ width: 8 }} />8</span>
            <span><i style={{ width: 12 }} />12</span>
            <span><i style={{ width: 16 }} />16</span>
            <span><i style={{ width: 24 }} />24</span>
            <span><i style={{ width: 32 }} />32</span>
          </div>
        ),
      },
      {
        id: 'divider',
        zh: '分割线',
        en: 'Dividers',
        demo: (zh) => (
          <div className="pd-cat-col">
            <span className="pd-cat-muted">{L(zh, '上方内容', 'Above')}</span>
            <hr className="pd-cat-hr" />
            <div className="pd-cat-hr-text"><span>{L(zh, '或', 'or')}</span></div>
            <div className="pd-cat-wrap">
              <span>{L(zh, '编辑', 'Edit')}</span>
              <i className="pd-cat-vr" />
              <span>{L(zh, '复制', 'Copy')}</span>
              <i className="pd-cat-vr" />
              <span>{L(zh, '删除', 'Delete')}</span>
            </div>
          </div>
        ),
      },
    ],
  },
  {
    id: 'navigation',
    zh: '导航',
    en: 'Navigation',
    items: [
      {
        id: 'menu',
        zh: '菜单',
        en: 'Menu',
        demo: (zh) => (
          <div className="pd-cat-menu">
            <span className="is-active"><RemixIcon name="dashboard-line" size={14} />{L(zh, '工作台', 'Dashboard')}</span>
            <span><RemixIcon name="folder-line" size={14} />{L(zh, '项目', 'Projects')}</span>
            <span><RemixIcon name="team-line" size={14} />{L(zh, '成员', 'Members')}</span>
            <span><RemixIcon name="settings-3-line" size={14} />{L(zh, '设置', 'Settings')}</span>
          </div>
        ),
      },
      {
        id: 'breadcrumb',
        zh: '面包屑',
        en: 'Breadcrumb',
        demo: (zh) => (
          <div className="pd-cat-crumb">
            <span>{L(zh, '首页', 'Home')}</span>
            <i>/</i>
            <span>{L(zh, '设计体系', 'Systems')}</span>
            <i>/</i>
            <b>{L(zh, '组件', 'Components')}</b>
          </div>
        ),
      },
      {
        id: 'tabs',
        zh: '标签页',
        en: 'Tabs',
        demo: (zh) => (
          <div className="pd-cat-tabs">
            <span className="is-active">{L(zh, '概览', 'Overview')}</span>
            <span>{L(zh, '详情', 'Details')}</span>
            <span>{L(zh, '记录', 'History')}</span>
          </div>
        ),
      },
      {
        id: 'pagination',
        zh: '分页',
        en: 'Pagination',
        demo: () => (
          <div className="pd-cat-pager">
            <span><RemixIcon name="arrow-left-s-line" size={14} /></span>
            <span className="is-active">1</span>
            <span>2</span>
            <span>3</span>
            <span className="is-plain">…</span>
            <span>10</span>
            <span><RemixIcon name="arrow-right-s-line" size={14} /></span>
          </div>
        ),
      },
      {
        id: 'steps',
        zh: '步骤条',
        en: 'Steps',
        demo: (zh) => (
          <div className="pd-cat-steps">
            <span className="is-done"><b><RemixIcon name="check-line" size={12} /></b>{L(zh, '提交', 'Submit')}</span>
            <i />
            <span className="is-active"><b>2</b>{L(zh, '审核', 'Review')}</span>
            <i />
            <span><b>3</b>{L(zh, '完成', 'Done')}</span>
          </div>
        ),
      },
    ],
  },
  {
    id: 'form',
    zh: '表单录入',
    en: 'Form input',
    items: [
      {
        id: 'input',
        zh: '输入框',
        en: 'Input',
        demo: (zh) => (
          <div className="pd-cat-col">
            <span className="pd-cat-input is-placeholder">{L(zh, '请输入内容', 'Type something')}</span>
            <span className="pd-cat-input is-focus">{L(zh, '已输入的文字', 'Entered text')}</span>
          </div>
        ),
      },
      {
        id: 'select',
        zh: '选择器',
        en: 'Select',
        demo: (zh) => (
          <div className="pd-cat-col">
            <span className="pd-cat-input is-select is-focus">
              {L(zh, '选项二', 'Option two')}
              <RemixIcon name="arrow-up-s-line" size={14} />
            </span>
            <div className="pd-cat-options">
              <span>{L(zh, '选项一', 'Option one')}</span>
              <span className="is-active">{L(zh, '选项二', 'Option two')}<RemixIcon name="check-line" size={12} /></span>
            </div>
          </div>
        ),
      },
      {
        id: 'choice',
        zh: '单选/复选/开关',
        en: 'Radio, checkbox, switch',
        demo: (zh) => (
          <div className="pd-cat-col">
            <div className="pd-cat-wrap">
              <span className="pd-cat-radio is-on" />{L(zh, '选中', 'On')}
              <span className="pd-cat-radio" />{L(zh, '未选', 'Off')}
            </div>
            <div className="pd-cat-wrap">
              <span className="pd-cat-check is-on"><RemixIcon name="check-line" size={11} /></span>{L(zh, '已勾选', 'Checked')}
              <span className="pd-cat-check" />{L(zh, '未勾选', 'Unchecked')}
            </div>
            <div className="pd-cat-wrap">
              <span className="pd-cat-switch is-on"><i /></span>{L(zh, '开', 'On')}
              <span className="pd-cat-switch"><i /></span>{L(zh, '关', 'Off')}
            </div>
          </div>
        ),
      },
      {
        id: 'date',
        zh: '日期选择',
        en: 'Date picker',
        demo: (zh) => (
          <div className="pd-cat-date">
            <div className="pd-cat-date__head">
              <RemixIcon name="arrow-left-s-line" size={12} />
              <b>{L(zh, '2026 年 12 月', 'Dec 2026')}</b>
              <RemixIcon name="arrow-right-s-line" size={12} />
            </div>
            <div className="pd-cat-date__days">
              {DAYS.map((day) => (
                <span key={day} className={day === 12 ? 'is-active' : day === 9 ? 'is-today' : undefined}>{day}</span>
              ))}
            </div>
          </div>
        ),
      },
      {
        id: 'upload',
        zh: '上传',
        en: 'Upload',
        demo: (zh) => (
          <div className="pd-cat-col">
            <div className="pd-cat-upload">
              <RemixIcon name="upload-cloud-2-line" size={18} />
              <span>{L(zh, '点击或拖拽文件上传', 'Click or drop files')}</span>
            </div>
            <span className="pd-cat-file">
              <RemixIcon name="file-line" size={13} />
              design.png
              <RemixIcon name="check-line" size={13} />
            </span>
          </div>
        ),
      },
      {
        id: 'form',
        zh: '表单',
        en: 'Form',
        demo: (zh) => (
          <div className="pd-cat-form">
            <span className="pd-cat-form__label">{L(zh, '名称', 'Name')}</span>
            <span className="pd-cat-input">PoissonDesign</span>
            <span className="pd-cat-form__label">{L(zh, '邮箱', 'Email')}</span>
            <span className="pd-cat-input is-error">name@</span>
            <em className="pd-cat-form__error">{L(zh, '请输入有效的邮箱', 'Enter a valid email')}</em>
            <div className="pd-cat-wrap is-end">
              <span className="pd-cat-btn">{L(zh, '取消', 'Cancel')}</span>
              <span className="pd-cat-btn is-primary">{L(zh, '提交', 'Submit')}</span>
            </div>
          </div>
        ),
      },
    ],
  },
  {
    id: 'data',
    zh: '数据展示',
    en: 'Data display',
    items: [
      {
        id: 'table',
        zh: '表格',
        en: 'Table',
        demo: (zh) => (
          <div className="pd-cat-table">
            <div className="is-head"><span>{L(zh, '名称', 'Name')}</span><span>{L(zh, '负责人', 'Owner')}</span><span>{L(zh, '状态', 'Status')}</span></div>
            <div><span>{L(zh, '官网改版', 'Website')}</span><span>{L(zh, '王一', 'Ann')}</span><span><i className="pd-cat-tag is-success">{L(zh, '已完成', 'Done')}</i></span></div>
            <div><span>{L(zh, '数据看板', 'Dashboard')}</span><span>{L(zh, '李二', 'Ben')}</span><span><i className="pd-cat-tag is-primary">{L(zh, '进行中', 'Active')}</i></span></div>
            <div><span>{L(zh, '移动端', 'Mobile')}</span><span>{L(zh, '张三', 'Cai')}</span><span><i className="pd-cat-tag is-warning">{L(zh, '待评审', 'Review')}</i></span></div>
          </div>
        ),
      },
      {
        id: 'list',
        zh: '列表',
        en: 'List',
        demo: (zh) => (
          <div className="pd-cat-list">
            <div><i className="pd-cat-avatar">A</i><span><b>{L(zh, '设计评审', 'Design review')}</b><small>{L(zh, '今天 14:00', 'Today 14:00')}</small></span><RemixIcon name="arrow-right-s-line" size={14} /></div>
            <div><i className="pd-cat-avatar is-alt">B</i><span><b>{L(zh, '需求同步', 'Planning sync')}</b><small>{L(zh, '明天 10:30', 'Tomorrow 10:30')}</small></span><RemixIcon name="arrow-right-s-line" size={14} /></div>
            <div><i className="pd-cat-avatar">C</i><span><b>{L(zh, '版本发布', 'Release')}</b><small>{L(zh, '周五', 'Friday')}</small></span><RemixIcon name="arrow-right-s-line" size={14} /></div>
          </div>
        ),
      },
      {
        id: 'card',
        zh: '卡片',
        en: 'Card',
        demo: (zh) => (
          <div className="pd-cat-card">
            <b>{L(zh, '项目概览', 'Project overview')}</b>
            <span>{L(zh, '本周完成 12 项任务，进度正常。', '12 tasks done this week, on track.')}</span>
            <div className="pd-cat-wrap is-end">
              <span className="pd-cat-btn is-text">{L(zh, '详情', 'Details')}</span>
              <span className="pd-cat-btn is-primary">{L(zh, '打开', 'Open')}</span>
            </div>
          </div>
        ),
      },
      {
        id: 'tag',
        zh: '标签',
        en: 'Tags',
        demo: (zh) => (
          <div className="pd-cat-wrap">
            <i className="pd-cat-tag">{L(zh, '默认', 'Default')}</i>
            <i className="pd-cat-tag is-primary">{L(zh, '主要', 'Primary')}</i>
            <i className="pd-cat-tag is-success">{L(zh, '成功', 'Success')}</i>
            <i className="pd-cat-tag is-warning">{L(zh, '警告', 'Warning')}</i>
            <i className="pd-cat-tag is-danger">{L(zh, '危险', 'Danger')}</i>
          </div>
        ),
      },
      {
        id: 'progress',
        zh: '进度条',
        en: 'Progress',
        demo: () => (
          <div className="pd-cat-col">
            <div className="pd-cat-progress"><i style={{ width: '30%' }} /><span>30%</span></div>
            <div className="pd-cat-progress"><i style={{ width: '64%' }} /><span>64%</span></div>
            <div className="pd-cat-progress is-success"><i style={{ width: '100%' }} /><span>100%</span></div>
          </div>
        ),
      },
      {
        id: 'avatar',
        zh: '头像',
        en: 'Avatar',
        demo: (zh) => (
          <div className="pd-cat-wrap">
            <i className="pd-cat-avatar is-lg">{L(zh, '泊', 'P')}</i>
            <i className="pd-cat-avatar">A</i>
            <i className="pd-cat-avatar is-alt">B</i>
            <span className="pd-cat-avatars">
              <i className="pd-cat-avatar">C</i>
              <i className="pd-cat-avatar is-alt">D</i>
              <i className="pd-cat-avatar is-more">+3</i>
            </span>
          </div>
        ),
      },
      {
        id: 'empty',
        zh: '空状态',
        en: 'Empty',
        demo: (zh) => (
          <div className="pd-cat-empty">
            <RemixIcon name="inbox-archive-line" size={26} />
            <span>{L(zh, '暂无数据', 'No data yet')}</span>
            <span className="pd-cat-btn is-primary is-sm">{L(zh, '新建', 'Create')}</span>
          </div>
        ),
      },
    ],
  },
  {
    id: 'feedback',
    zh: '反馈',
    en: 'Feedback',
    items: [
      {
        id: 'modal',
        zh: '弹窗',
        en: 'Modal',
        demo: (zh) => (
          <div className="pd-cat-stage">
            <div className="pd-cat-modal">
              <b>{L(zh, '确认删除？', 'Delete this?')}</b>
              <span>{L(zh, '删除后无法恢复。', 'This cannot be undone.')}</span>
              <div className="pd-cat-wrap is-end">
                <span className="pd-cat-btn is-sm">{L(zh, '取消', 'Cancel')}</span>
                <span className="pd-cat-btn is-sm is-danger">{L(zh, '删除', 'Delete')}</span>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'drawer',
        zh: '抽屉',
        en: 'Drawer',
        demo: (zh) => (
          <div className="pd-cat-stage is-drawer">
            <div className="pd-cat-drawer">
              <b>{L(zh, '筛选', 'Filters')}<RemixIcon name="close-line" size={12} /></b>
              <i />
              <i />
              <i className="is-short" />
              <span className="pd-cat-btn is-primary is-sm">{L(zh, '应用', 'Apply')}</span>
            </div>
          </div>
        ),
      },
      {
        id: 'tooltip',
        zh: '提示',
        en: 'Tooltip',
        demo: (zh) => (
          <div className="pd-cat-tooltip">
            <span className="pd-cat-tooltip__bubble">{L(zh, '复制链接', 'Copy link')}</span>
            <span className="pd-cat-icon"><RemixIcon name="share-forward-line" size={16} /></span>
          </div>
        ),
      },
      {
        id: 'notification',
        zh: '通知',
        en: 'Notification',
        demo: (zh) => (
          <div className="pd-cat-notice">
            <span className="pd-cat-notice__icon"><RemixIcon name="notification-3-line" size={14} /></span>
            <span>
              <b>{L(zh, '导出完成', 'Export finished')}</b>
              <small>{L(zh, '报告已保存到下载目录。', 'The report was saved.')}</small>
            </span>
            <RemixIcon name="close-line" size={12} />
          </div>
        ),
      },
      {
        id: 'alert',
        zh: '警告',
        en: 'Alert',
        demo: (zh) => (
          <div className="pd-cat-col">
            <span className="pd-cat-alert is-info"><RemixIcon name="information-line" size={13} />{L(zh, '信息提示', 'Information')}</span>
            <span className="pd-cat-alert is-success"><RemixIcon name="check-line" size={13} />{L(zh, '操作成功', 'Saved')}</span>
            <span className="pd-cat-alert is-warning"><RemixIcon name="error-warning-line" size={13} />{L(zh, '请注意检查', 'Check this')}</span>
            <span className="pd-cat-alert is-danger"><RemixIcon name="error-warning-line" size={13} />{L(zh, '提交失败', 'Failed')}</span>
          </div>
        ),
      },
      {
        id: 'loading',
        zh: '加载',
        en: 'Loading',
        demo: (zh) => (
          <div className="pd-cat-wrap">
            <span className="pd-cat-spinner" />
            <span className="pd-cat-btn is-primary"><span className="pd-cat-spinner is-sm" />{L(zh, '加载中', 'Loading')}</span>
          </div>
        ),
      },
      {
        id: 'skeleton',
        zh: '骨架屏',
        en: 'Skeleton',
        demo: () => (
          <div className="pd-cat-skeleton">
            <i className="is-avatar" />
            <span>
              <i />
              <i />
              <i className="is-short" />
            </span>
          </div>
        ),
      },
    ],
  },
];

export const CATALOG_CATEGORY_IDS = CATEGORIES.map((category) => category.id);

export function PoissonComponentCatalog({ theme, zh }: { theme: CatalogTheme; zh: boolean }) {
  const [filter, setFilter] = useState<'all' | CategoryId>('all');
  const vars = {
    '--c-primary': theme.primary,
    '--c-on-primary': theme.onPrimary,
    '--c-text': theme.text,
    '--c-muted': theme.muted,
    '--c-border': theme.border,
    '--c-surface': theme.surface,
    '--c-subtle': theme.subtle,
    '--c-success': theme.success,
    '--c-warning': theme.warning,
    '--c-danger': theme.danger,
    '--c-radius': theme.radius,
    '--c-radius-card': theme.radiusCard,
    '--c-font': theme.font,
  } as CSSProperties;
  const visible = filter === 'all' ? CATEGORIES : CATEGORIES.filter((category) => category.id === filter);
  return (
    <div className="pd-cat" data-testid="pd-dsd-catalog">
      <div className="pd-cat__nav" role="tablist" aria-label={L(zh, '组件分类', 'Component groups')}>
        {[{ id: 'all' as const, zh: '全部', en: 'All' }, ...CATEGORIES].map((category) => (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={filter === category.id}
            className={`pd-cat__chip${filter === category.id ? ' is-active' : ''}`}
            data-testid={`pd-cat-filter-${category.id}`}
            onClick={() => setFilter(category.id)}
          >
            {L(zh, category.zh, category.en)}
          </button>
        ))}
      </div>
      {visible.map((category) => (
        <section key={category.id} className="pd-cat__group" data-testid={`pd-cat-group-${category.id}`}>
          <div className="pd-cat__group-head">
            <h4 className="pd-cat__group-title">{L(zh, category.zh, category.en)}</h4>
            <span className="pd-cat__group-items">
              {category.items.map((item) => L(zh, item.zh, item.en)).join(L(zh, '、', ', '))}
            </span>
          </div>
          <div className="pd-cat__grid" style={vars}>
            {category.items.map((item) => (
              <figure key={item.id} className="pd-cat__tile" data-testid={`pd-cat-item-${item.id}`}>
                <div className="pd-cat__demo">{item.demo(zh)}</div>
                <figcaption>{L(zh, item.zh, item.en)}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
