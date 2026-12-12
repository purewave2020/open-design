// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildPoissonMemberItems,
  buildPoissonSlashItems,
  PoissonMemberPopover,
  PoissonSlashPopover,
  POISSON_MOCK_MEMBERS,
} from '../../../src/components/poisson/PoissonComposerPopovers';
import { poissonCopy } from '../../../src/components/poisson/copy';
import type { DesignSystemSummary, ProjectFile, SkillSummary } from '../../../src/types';

const copy = poissonCopy('en');
const skills = [
  { id: 'deck', name: 'deck-builder', description: 'Slides' },
  { id: 'web', name: 'web-prototype', description: 'Pages' },
] as unknown as SkillSummary[];
const designSystems = [
  { id: 'user:a', title: 'Teal admin', category: 'Custom', summary: 'Admin console', swatches: ['#fff', '#eee', '#111', '#00b0b0'] },
] as DesignSystemSummary[];
const files = [
  { name: 'index.html', path: 'index.html', type: 'file', size: 1, mtime: 2, kind: 'html', mime: 'text/html' },
  { name: 'src', path: 'src', type: 'dir', size: 0, mtime: 1, kind: 'binary', mime: '' },
] as ProjectFile[];

afterEach(cleanup);

describe('composer "/" palette (skills / MCP / design systems / design files)', () => {
  it('groups skills, MCP servers, design systems and design files', () => {
    const items = buildPoissonSlashItems({
      query: '',
      tab: 'all',
      skills,
      mcpServers: [{ id: 'figma', label: 'Figma MCP', transport: 'stdio' } as never],
      designSystems,
      currentDesignSystemId: 'user:a',
      files,
    });
    expect(items.map((i) => i.kind)).toEqual(['skill', 'skill', 'mcp', 'design-system', 'file']);
    const ds = items.find((i) => i.kind === 'design-system');
    expect(ds && ds.kind === 'design-system' && ds.current).toBe(true);
  });

  it('filters by query and tab', () => {
    expect(buildPoissonSlashItems({ query: 'deck', tab: 'all', skills, mcpServers: [], designSystems, files })).toHaveLength(1);
    expect(
      buildPoissonSlashItems({ query: '', tab: 'files', skills, mcpServers: [], designSystems, files }).map((i) => i.kind),
    ).toEqual(['file']);
  });

  it('renders the tabs and picks an item', () => {
    const onPick = vi.fn();
    const onTabChange = vi.fn();
    const items = buildPoissonSlashItems({ query: '', tab: 'all', skills, mcpServers: [], designSystems, files });
    render(
      <PoissonSlashPopover items={items} tab="all" onTabChange={onTabChange} activeIndex={0} onPick={onPick} onHover={() => {}} copy={copy} />,
    );
    expect(Array.from(document.querySelectorAll('.pd-popover__tab')).map((t) => t.textContent)).toEqual([
      copy.slashAll, copy.slashSkills, copy.slashMcp, copy.slashDesignSystems, copy.slashDesignFiles,
    ]);
    fireEvent.click(screen.getByTestId('pd-slash-tab-design-systems'));
    expect(onTabChange).toHaveBeenCalledWith('design-systems');
    fireEvent.click(screen.getAllByTestId('pd-slash-item-design-system')[0]!);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ kind: 'design-system' }));
  });
});

describe('composer "@" palette (digital employees / people, mock directory)', () => {
  it('splits the directory by kind and filters by text', () => {
    const digital = buildPoissonMemberItems('', 'digital');
    const human = buildPoissonMemberItems('', 'human');
    expect(digital.length + human.length).toBe(POISSON_MOCK_MEMBERS.length);
    expect(digital.every((m) => m.kind === 'digital')).toBe(true);
    const someone = human[0]!;
    expect(buildPoissonMemberItems(someone.name, 'all').map((m) => m.id)).toContain(someone.id);
  });

  it('renders both groups and picks a member', () => {
    const onPick = vi.fn();
    render(
      <PoissonMemberPopover
        items={buildPoissonMemberItems('', 'all')}
        tab="all"
        onTabChange={() => {}}
        activeIndex={0}
        onPick={onPick}
        onHover={() => {}}
        copy={copy}
      />,
    );
    const sections = Array.from(document.querySelectorAll('.pd-popover__section')).map((s) => s.textContent);
    expect(sections).toEqual([copy.digitalEmployees, copy.humanEmployees]);
    fireEvent.click(screen.getAllByTestId('pd-member-item-human')[0]!);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ kind: 'human' }));
  });
});
