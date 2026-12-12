import { useEffect, useRef } from 'react';
import type { DesignSystemSummary, ProjectFile, SkillSummary } from '../../types';
import type { McpServerConfig } from '../../state/mcp';
import { RemixIcon } from '../RemixIcon';
import type { PoissonCopy } from './copy';

/* ------------------------------------------------------------------ */
/* "/" — 技能 · MCP · 设计体系 · 设计文件                                  */
/* ------------------------------------------------------------------ */

export type PoissonSlashTab = 'all' | 'skills' | 'mcp' | 'design-systems' | 'files';

export type PoissonSlashItem =
  | { key: string; kind: 'skill'; label: string; desc: string; skill: SkillSummary }
  | { key: string; kind: 'mcp'; label: string; desc: string; server: McpServerConfig }
  | { key: string; kind: 'design-system'; label: string; desc: string; system: DesignSystemSummary; current: boolean }
  | { key: string; kind: 'file'; label: string; desc: string; path: string };

const SLASH_GROUP_ORDER: Array<PoissonSlashItem['kind']> = ['skill', 'mcp', 'design-system', 'file'];
const SLASH_GROUP_LIMIT = 8;

function matches(needle: string, ...fields: Array<string | undefined | null>): boolean {
  if (!needle) return true;
  return fields.some((field) => (field ?? '').toLowerCase().includes(needle));
}

export function buildPoissonSlashItems(input: {
  query: string;
  tab: PoissonSlashTab;
  skills: SkillSummary[];
  mcpServers: McpServerConfig[];
  designSystems: DesignSystemSummary[];
  currentDesignSystemId?: string | null;
  files: ProjectFile[];
}): PoissonSlashItem[] {
  const needle = input.query.trim().toLowerCase();
  const show = (tab: PoissonSlashTab) => input.tab === 'all' || input.tab === tab;
  const limit = input.tab === 'all' ? SLASH_GROUP_LIMIT : 60;
  const items: PoissonSlashItem[] = [];
  if (show('skills')) {
    items.push(
      ...input.skills
        .filter((skill) => matches(needle, skill.name, skill.id, skill.description))
        .slice(0, limit)
        .map((skill) => ({
          key: `skill:${skill.id}`,
          kind: 'skill' as const,
          label: skill.name,
          desc: skill.description ?? '',
          skill,
        })),
    );
  }
  if (show('mcp')) {
    items.push(
      ...input.mcpServers
        .filter((server) => matches(needle, server.id, server.label, server.transport))
        .slice(0, limit)
        .map((server) => ({
          key: `mcp:${server.id}`,
          kind: 'mcp' as const,
          label: server.label || server.id,
          desc: server.transport,
          server,
        })),
    );
  }
  if (show('design-systems')) {
    items.push(
      ...input.designSystems
        .filter((system) => matches(needle, system.title, system.summary, system.category))
        .slice(0, limit)
        .map((system) => ({
          key: `ds:${system.id}`,
          kind: 'design-system' as const,
          label: system.title,
          desc: system.summary || system.category,
          system,
          current: system.id === input.currentDesignSystemId,
        })),
    );
  }
  if (show('files')) {
    items.push(
      ...input.files
        .filter((file) => file.type === undefined || file.type === 'file')
        .filter((file) => matches(needle, file.path ?? file.name))
        .sort((a, b) => b.mtime - a.mtime)
        .slice(0, limit)
        .map((file) => ({
          key: `file:${file.path ?? file.name}`,
          kind: 'file' as const,
          label: (file.path ?? file.name).split('/').pop() ?? file.name,
          desc: file.path ?? file.name,
          path: file.path ?? file.name,
        })),
    );
  }
  return items;
}

const SLASH_ICON: Record<PoissonSlashItem['kind'], Parameters<typeof RemixIcon>[0]['name']> = {
  skill: 'sparkling-line',
  mcp: 'puzzle-line',
  'design-system': 'palette-line',
  file: 'file-line',
};

function slashGroupLabel(kind: PoissonSlashItem['kind'], copy: PoissonCopy): string {
  switch (kind) {
    case 'skill':
      return copy.slashSkills;
    case 'mcp':
      return copy.slashMcp;
    case 'design-system':
      return copy.slashDesignSystems;
    default:
      return copy.slashDesignFiles;
  }
}

function useActiveRowIntoView(activeIndex: number) {
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const row = list.querySelector<HTMLElement>(`[data-pd-index="${activeIndex}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);
  return listRef;
}

export function PoissonSlashPopover({
  items,
  tab,
  onTabChange,
  activeIndex,
  onPick,
  onHover,
  copy,
  designSystemsLoading,
}: {
  items: PoissonSlashItem[];
  tab: PoissonSlashTab;
  onTabChange: (tab: PoissonSlashTab) => void;
  activeIndex: number;
  onPick: (item: PoissonSlashItem) => void;
  onHover: (index: number) => void;
  copy: PoissonCopy;
  designSystemsLoading?: boolean;
}) {
  const listRef = useActiveRowIntoView(activeIndex);
  const tabs: Array<[PoissonSlashTab, string]> = [
    ['all', copy.slashAll],
    ['skills', copy.slashSkills],
    ['mcp', copy.slashMcp],
    ['design-systems', copy.slashDesignSystems],
    ['files', copy.slashDesignFiles],
  ];
  let lastKind: PoissonSlashItem['kind'] | null = null;
  return (
    <div className="pd-popover" data-testid="pd-slash-popover" onMouseDown={(event) => event.preventDefault()}>
      <div className="pd-popover__tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`pd-popover__tab${tab === id ? ' is-active' : ''}`}
            data-testid={`pd-slash-tab-${id}`}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="pd-popover__list" ref={listRef} role="listbox">
        {items.length === 0 ? (
          <div className="pd-popover__empty">
            {designSystemsLoading && (tab === 'design-systems' || tab === 'all') ? copy.loading : copy.noResults}
          </div>
        ) : (
          items.map((item, index) => {
            const header = tab === 'all' && item.kind !== lastKind ? slashGroupLabel(item.kind, copy) : null;
            lastKind = item.kind;
            return (
              <div key={item.key}>
                {header ? <div className="pd-popover__section">{header}</div> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  data-pd-index={index}
                  data-testid={`pd-slash-item-${item.kind}`}
                  className={`pd-popover__item${index === activeIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => onHover(index)}
                  onClick={() => onPick(item)}
                >
                  <span className={`pd-popover__icon pd-popover__icon--${item.kind}`} aria-hidden>
                    {item.kind === 'design-system' && (item.system.swatches?.length ?? 0) > 0 ? (
                      <span className="pd-popover__swatches">
                        {(item.system.swatches ?? []).slice(0, 3).map((color, i) => (
                          <span key={`${color}-${i}`} style={{ background: color }} />
                        ))}
                      </span>
                    ) : (
                      <RemixIcon name={SLASH_ICON[item.kind]} size={15} />
                    )}
                  </span>
                  <span className="pd-popover__body">
                    <span className="pd-popover__label">{item.label}</span>
                    {item.desc ? <span className="pd-popover__desc">{item.desc}</span> : null}
                  </span>
                  {item.kind === 'design-system' && item.current ? (
                    <span className="pd-popover__badge">{copy.current}</span>
                  ) : (
                    <span className="pd-popover__kind">{slashGroupLabel(item.kind, copy)}</span>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
      <div className="pd-popover__foot">{copy.popoverHint}</div>
    </div>
  );
}

export function poissonSlashGroupOrder(): Array<PoissonSlashItem['kind']> {
  return SLASH_GROUP_ORDER;
}

/* ------------------------------------------------------------------ */
/* "@" — 数字员工 · 真人员工 (mock until the platform directory is wired)  */
/* ------------------------------------------------------------------ */

export type PoissonMemberTab = 'all' | 'digital' | 'human';

export interface PoissonMember {
  id: string;
  kind: 'digital' | 'human';
  name: string;
  role: string;
  /** Department / team, or the agent's speciality. */
  group: string;
  status: 'online' | 'busy' | 'offline';
  color: string;
}

// TODO(platform): replace with the organisation directory from the platform
// API (digital employees = configured agents, human employees = members).
export const POISSON_MOCK_MEMBERS: PoissonMember[] = [
  { id: 'agent-ui', kind: 'digital', name: 'UI 设计师 · 小泊', role: '界面视觉设计', group: '设计数字员工', status: 'online', color: '#00b0b0' },
  { id: 'agent-ux', kind: 'digital', name: '交互设计师 · 小松', role: '交互流程与原型', group: '设计数字员工', status: 'online', color: '#3b82f6' },
  { id: 'agent-fe', kind: 'digital', name: '前端工程师 · 小码', role: 'HTML / CSS / JS 实现', group: '研发数字员工', status: 'online', color: '#8b5cf6' },
  { id: 'agent-pm', kind: 'digital', name: '产品助理 · 小策', role: '需求梳理与 PRD', group: '产品数字员工', status: 'busy', color: '#f59e0b' },
  { id: 'agent-copy', kind: 'digital', name: '文案策划 · 小文', role: '界面文案与品牌语气', group: '内容数字员工', status: 'online', color: '#ec4899' },
  { id: 'agent-qa', kind: 'digital', name: '体验走查 · 小检', role: '可用性与规范检查', group: '质量数字员工', status: 'offline', color: '#10b981' },
  { id: 'user-zhangwei', kind: 'human', name: '张伟', role: '产品经理', group: '产品部', status: 'online', color: '#0ea5e9' },
  { id: 'user-lina', kind: 'human', name: '李娜', role: 'UI 设计师', group: '设计中心', status: 'online', color: '#f97316' },
  { id: 'user-wangfang', kind: 'human', name: '王芳', role: '交互设计师', group: '设计中心', status: 'busy', color: '#a855f7' },
  { id: 'user-liuyang', kind: 'human', name: '刘洋', role: '前端开发', group: '研发部', status: 'online', color: '#22c55e' },
  { id: 'user-chenjing', kind: 'human', name: '陈静', role: '测试工程师', group: '质量部', status: 'offline', color: '#ef4444' },
  { id: 'user-zhaolei', kind: 'human', name: '赵磊', role: '技术负责人', group: '研发部', status: 'online', color: '#6366f1' },
];

export function buildPoissonMemberItems(query: string, tab: PoissonMemberTab): PoissonMember[] {
  const needle = query.trim().toLowerCase();
  return POISSON_MOCK_MEMBERS
    .filter((member) => tab === 'all' || member.kind === tab)
    .filter((member) => matches(needle, member.name, member.role, member.group));
}

export function PoissonMemberPopover({
  items,
  tab,
  onTabChange,
  activeIndex,
  onPick,
  onHover,
  copy,
}: {
  items: PoissonMember[];
  tab: PoissonMemberTab;
  onTabChange: (tab: PoissonMemberTab) => void;
  activeIndex: number;
  onPick: (member: PoissonMember) => void;
  onHover: (index: number) => void;
  copy: PoissonCopy;
}) {
  const listRef = useActiveRowIntoView(activeIndex);
  const tabs: Array<[PoissonMemberTab, string]> = [
    ['all', copy.slashAll],
    ['digital', copy.digitalEmployees],
    ['human', copy.humanEmployees],
  ];
  let lastKind: PoissonMember['kind'] | null = null;
  return (
    <div className="pd-popover" data-testid="pd-member-popover" onMouseDown={(event) => event.preventDefault()}>
      <div className="pd-popover__tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`pd-popover__tab${tab === id ? ' is-active' : ''}`}
            data-testid={`pd-member-tab-${id}`}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="pd-popover__list" ref={listRef} role="listbox">
        {items.length === 0 ? (
          <div className="pd-popover__empty">{copy.noResults}</div>
        ) : (
          items.map((member, index) => {
            const header = tab === 'all' && member.kind !== lastKind
              ? member.kind === 'digital' ? copy.digitalEmployees : copy.humanEmployees
              : null;
            lastKind = member.kind;
            return (
              <div key={member.id}>
                {header ? <div className="pd-popover__section">{header}</div> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  data-pd-index={index}
                  data-testid={`pd-member-item-${member.kind}`}
                  className={`pd-popover__item${index === activeIndex ? ' is-active' : ''}`}
                  onMouseEnter={() => onHover(index)}
                  onClick={() => onPick(member)}
                >
                  <span
                    className={`pd-avatar pd-avatar--${member.kind}`}
                    style={{ background: member.color }}
                    aria-hidden
                  >
                    {member.kind === 'digital' ? (
                      <RemixIcon name="robot-2-line" size={14} />
                    ) : (
                      member.name.slice(0, 1)
                    )}
                    <span className={`pd-avatar__status is-${member.status}`} />
                  </span>
                  <span className="pd-popover__body">
                    <span className="pd-popover__label">{member.name}</span>
                    <span className="pd-popover__desc">{member.role} · {member.group}</span>
                  </span>
                  <span className="pd-popover__kind">
                    {member.kind === 'digital' ? copy.digitalEmployeeShort : copy.humanEmployeeShort}
                  </span>
                </button>
              </div>
            );
          })
        )}
      </div>
      <div className="pd-popover__foot">{copy.memberMockHint}</div>
    </div>
  );
}
