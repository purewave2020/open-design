/**
 * PoissonDesign 官方预设 (问题文档 #8): twenty built-in design systems from
 * the big companies — ten from abroad, ten from China — with the quick
 * navigation the product doc pairs them with. The packages themselves live in
 * `design-systems/<id>/` (manifest.json + DESIGN.md + tokens.css +
 * components.html); this table only carries how the 设计体系 page lists them.
 */
import type { Locale } from '../../i18n/types';

export type OfficialRegion = 'intl' | 'cn';

export interface OfficialDesignSystem {
  /** The bundled design-system id (`design-systems/<id>`). */
  id: string;
  region: OfficialRegion;
  company: string;
  companyEn: string;
  name: string;
  highlight: string;
  highlightEn: string;
}

export const OFFICIAL_DESIGN_SYSTEMS: readonly OfficialDesignSystem[] = [
  { id: 'material-3', region: 'intl', company: 'Google', companyEn: 'Google', name: 'Material Design 3', highlight: '动态色彩（Material You）、跨端一致性标杆、规范最详尽', highlightEn: 'Dynamic color (Material You), the cross-platform consistency benchmark, the most detailed specs' },
  { id: 'apple-hig', region: 'intl', company: 'Apple', companyEn: 'Apple', name: 'Human Interface Guidelines', highlight: '交互细节极致、原生质感、无障碍规范权威', highlightEn: 'Meticulous interaction detail, native feel, authoritative accessibility guidance' },
  { id: 'fluent-2', region: 'intl', company: 'Microsoft', companyEn: 'Microsoft', name: 'Fluent Design 2', highlight: '深度 / 材质 / 动效五大元素、暗色模式优秀、跨端统一', highlightEn: 'Depth, material and motion principles, excellent dark mode, cross-platform unity' },
  { id: 'carbon', region: 'intl', company: 'IBM', companyEn: 'IBM', name: 'Carbon Design System', highlight: '企业级复杂场景、数据密集型界面、A11y 标杆', highlightEn: 'Complex enterprise scenarios, data-dense interfaces, an accessibility benchmark' },
  { id: 'polaris', region: 'intl', company: 'Shopify', companyEn: 'Shopify', name: 'Polaris', highlight: '电商场景垂直深耕、商家后台交互范式', highlightEn: 'Deep e-commerce focus, the reference for merchant admin interactions' },
  { id: 'lightning', region: 'intl', company: 'Salesforce', companyEn: 'Salesforce', name: 'Lightning Design System', highlight: '超大型 SaaS 组件体系、企业级表单与表格规范', highlightEn: 'A huge SaaS component system, enterprise form and table standards' },
  { id: 'spectrum', region: 'intl', company: 'Adobe', companyEn: 'Adobe', name: 'Spectrum', highlight: '专业创作工具场景、深色主题、密集工具栏设计', highlightEn: 'Professional creative tools, dark themes, dense toolbar design' },
  { id: 'atlassian', region: 'intl', company: 'Atlassian', companyEn: 'Atlassian', name: 'Atlassian Design System', highlight: '协作工具交互范式、Token 分层清晰', highlightEn: 'Collaboration tool patterns, a clearly layered token system' },
  { id: 'primer', region: 'intl', company: 'GitHub', companyEn: 'GitHub', name: 'Primer', highlight: '开发者产品典范、开源透明、可访问性强', highlightEn: 'The canon for developer products, open and transparent, strong accessibility' },
  { id: 'cloudscape', region: 'intl', company: 'AWS', companyEn: 'AWS', name: 'Cloudscape', highlight: '云服务控制台复杂场景、数据表格与向导设计', highlightEn: 'Complex cloud consoles, data tables and wizard flows' },
  { id: 'ant-design', region: 'cn', company: '蚂蚁集团', companyEn: 'Ant Group', name: 'Ant Design', highlight: '国内事实标准、B 端组件最全、生态最成熟', highlightEn: 'The de facto standard in China, the fullest B2B component set, the most mature ecosystem' },
  { id: 'tdesign', region: 'cn', company: '腾讯', companyEn: 'Tencent', name: 'TDesign', highlight: '多端统一（Web / 小程序 / 移动）、大厂级规范', highlightEn: 'One system for Web, mini-programs and mobile, big-company grade specs' },
  { id: 'arco-design', region: 'cn', company: '字节跳动', companyEn: 'ByteDance', name: 'Arco Design', highlight: '视觉现代、主题定制灵活、Token 体系清晰', highlightEn: 'Modern visuals, flexible theming, a clear token system' },
  { id: 'element-plus', region: 'cn', company: '饿了么', companyEn: 'Ele.me', name: 'Element Plus', highlight: 'Vue 生态首选、上手快、社区资源丰富', highlightEn: 'The Vue ecosystem favourite, quick to learn, rich community resources' },
  { id: 'harmonyos', region: 'cn', company: '华为', companyEn: 'Huawei', name: 'HarmonyOS Design', highlight: '全场景分布式设计、原子化服务、鸿蒙生态专属', highlightEn: 'All-scenario distributed design, atomic services, built for the HarmonyOS ecosystem' },
  { id: 'fusion-design', region: 'cn', company: '阿里巴巴', companyEn: 'Alibaba', name: 'Fusion Design', highlight: '中后台场景、模块化主题配置', highlightEn: 'Middle-platform scenarios, modular theme configuration' },
  { id: 'weui', region: 'cn', company: '微信', companyEn: 'WeChat', name: 'WeUI', highlight: '小程序原生体验、轻量克制、微信生态标配', highlightEn: 'Native mini-program experience, light and restrained, the WeChat standard' },
  { id: 'nutui', region: 'cn', company: '京东', companyEn: 'JD.com', name: 'NutUI', highlight: '移动端电商组件、京东 APP 同款视觉语言', highlightEn: 'Mobile e-commerce components in the JD app\'s visual language' },
  { id: 'vant', region: 'cn', company: '有赞', companyEn: 'Youzan', name: 'Vant', highlight: '移动端 Vue 组件、轻量易用、电商场景扎实', highlightEn: 'Mobile Vue components, light and easy, proven in e-commerce' },
  { id: 'xiaomi', region: 'cn', company: '小米', companyEn: 'Xiaomi', name: 'MIUI / Xiaomi Design', highlight: '系统级设计语言、硬件 + 软件全场景统一', highlightEn: 'A system-level design language unifying hardware and software' },
];

export interface OfficialQuickNav {
  id: string;
  label: string;
  labelEn: string;
  ids: readonly string[];
}

/** 快速导航 — what to reach for, by job. */
export const OFFICIAL_QUICK_NAV: readonly OfficialQuickNav[] = [
  { id: 'general', label: '想学通用设计语言', labelEn: 'Learn a general design language', ids: ['material-3', 'apple-hig'] },
  { id: 'b2b', label: '做 B 端中后台', labelEn: 'B2B admin & middle platforms', ids: ['ant-design', 'arco-design', 'carbon'] },
  { id: 'mobile', label: '做移动端', labelEn: 'Mobile', ids: ['weui', 'vant', 'nutui'] },
  { id: 'system', label: '做设计系统本身（Token / 多端）', labelEn: 'Design systems themselves (tokens / multi-platform)', ids: ['tdesign', 'spectrum', 'fluent-2'] },
  { id: 'saas', label: '做 SaaS / 开发者工具', labelEn: 'SaaS & developer tools', ids: ['polaris', 'primer', 'cloudscape'] },
];

export const OFFICIAL_DESIGN_SYSTEM_IDS: ReadonlySet<string> = new Set(OFFICIAL_DESIGN_SYSTEMS.map((entry) => entry.id));

export function officialDesignSystem(id: string): OfficialDesignSystem | undefined {
  return OFFICIAL_DESIGN_SYSTEMS.find((entry) => entry.id === id);
}

export function isChineseLocale(locale: Locale): boolean {
  return locale === 'zh-CN' || locale === 'zh-TW';
}
