import { describe, expect, it, vi } from 'vitest';

import { homeAutoSendKeys, sendHomePromptToProject } from '../../src/components/home-send-to-project';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe('sendHomePromptToProject', () => {
  it('opens a new conversation in the project and queues the prompt and attachments for auto-send', async () => {
    const storage = memoryStorage();
    storage.values.set(homeAutoSendKeys('p1').amrGateWitness, 'stale');
    const createConversation = vi.fn(async () => ({ id: 'c-new' }) as never);
    const uploadProjectFiles = vi.fn(async () => ({
      uploaded: [{ path: 'brief.pdf', name: 'brief.pdf', kind: 'file' as const, size: 3 }],
      failed: [],
    }));
    const navigate = vi.fn();
    const file = new File(['abc'], 'brief.pdf');

    const result = await sendHomePromptToProject(
      {
        projectId: 'p1',
        prompt: '  continue the landing page  ',
        files: [file],
        sessionMode: 'design',
        runContext: { workspaceItems: [{ id: 'w1', kind: 'project', label: 'Ref' }] } as never,
      },
      { createConversation, uploadProjectFiles, navigate, storage },
    );

    expect(result).toMatchObject({ ok: true, conversationId: 'c-new', failedUploads: 0 });
    expect(createConversation).toHaveBeenCalledWith('p1', undefined, { sessionMode: 'design' });
    expect(uploadProjectFiles).toHaveBeenCalledWith('p1', [file]);
    const keys = homeAutoSendKeys('p1');
    expect(storage.values.get(keys.flag)).toBe('1');
    expect(storage.values.get(keys.prompt)).toBe('continue the landing page');
    expect(JSON.parse(storage.values.get(keys.attachments)!)).toEqual([
      { path: 'brief.pdf', name: 'brief.pdf', kind: 'file', size: 3 },
    ]);
    expect(JSON.parse(storage.values.get(keys.context)!).workspaceItems).toHaveLength(1);
    expect(storage.values.has(keys.amrGateWitness)).toBe(false);
    expect(navigate).toHaveBeenCalledWith({ kind: 'project', projectId: 'p1', conversationId: 'c-new', fileName: null });
  });

  it('reports a failed conversation create without navigating', async () => {
    const navigate = vi.fn();
    const result = await sendHomePromptToProject(
      { projectId: 'p1', prompt: 'hello' },
      { createConversation: vi.fn(async () => null), navigate, storage: memoryStorage() },
    );
    expect(result).toEqual({ ok: false, reason: 'conversation_failed' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does nothing for an empty send', async () => {
    const createConversation = vi.fn();
    const result = await sendHomePromptToProject(
      { projectId: 'p1', prompt: '   ' },
      { createConversation, storage: memoryStorage() },
    );
    expect(result).toEqual({ ok: false, reason: 'nothing_to_send' });
    expect(createConversation).not.toHaveBeenCalled();
  });
});
