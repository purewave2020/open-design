// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UserProjectPicker } from '../../src/components/UserProjectPicker';
import type { Project } from '../../src/types';

function project(id: string, name: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    name,
    skillId: null,
    designSystemId: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  } as Project;
}

const PROJECTS: Project[] = [
  project('p-old', 'Older landing page', {
    updatedAt: 10,
    metadata: { kind: 'prototype', baseDir: 'E:\\ws\\alice@example.test\\p-old', importedFrom: 'user-workspace' },
  } as Partial<Project>),
  project('p-new', 'Fresh dashboard', {
    updatedAt: 20,
    metadata: { kind: 'prototype', baseDir: 'E:\\ws\\alice@example.test\\p-new', importedFrom: 'user-workspace' },
  } as Partial<Project>),
  project('p-brand', 'Brand backing project', { metadata: { kind: 'brand' } } as Partial<Project>),
];

afterEach(() => cleanup());

describe('UserProjectPicker', () => {
  it('defaults to a new project and lists the user\'s projects, newest first', () => {
    const onSelect = vi.fn();
    render(
      <UserProjectPicker
        projects={PROJECTS}
        selectedProjectId={null}
        onSelect={onSelect}
        workspaceDir="E:\ws\alice@example.test"
      />,
    );
    expect(screen.getByTestId('user-project-trigger').textContent).toContain('New project');
    fireEvent.click(screen.getByTestId('user-project-trigger'));
    const options = screen.getAllByTestId('user-project-option');
    expect(options.map((option) => option.getAttribute('data-project-id'))).toEqual(['p-new', 'p-old']);
    expect(options[0]!.textContent).toContain('E:\\ws\\alice@example.test\\p-new');
    expect(screen.getByTestId('user-project-new').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('user-project-new').textContent).toContain('E:\\ws\\alice@example.test');

    fireEvent.click(options[1]!);
    expect(onSelect).toHaveBeenCalledWith('p-old');
    expect(screen.queryByTestId('user-project-panel')).toBeNull();
  });

  it('names the selected project on the trigger and clears back to a new project', () => {
    const onSelect = vi.fn();
    render(<UserProjectPicker projects={PROJECTS} selectedProjectId="p-old" onSelect={onSelect} />);
    expect(screen.getByTestId('user-project-trigger').textContent).toContain('Older landing page');
    fireEvent.click(screen.getByTestId('user-project-clear'));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('filters a long list by name or directory', () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      project(`p-${index}`, `Project ${index}`, { updatedAt: index } as Partial<Project>));
    render(<UserProjectPicker projects={[...many, ...PROJECTS]} selectedProjectId={null} onSelect={() => {}} />);
    fireEvent.click(screen.getByTestId('user-project-trigger'));
    fireEvent.change(screen.getByTestId('user-project-search'), { target: { value: 'dashboard' } });
    const options = screen.getAllByTestId('user-project-option');
    expect(options.map((option) => option.getAttribute('data-project-id'))).toEqual(['p-new']);
  });
});
