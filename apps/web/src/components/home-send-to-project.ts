// Home composer → an existing project of the signed-in user.
//
// With email sign-in every project has its own directory, and the Home
// composer's project picker lets the user send a prompt into one of them
// instead of creating a new project. The send opens a fresh conversation in
// that project and hands the prompt (plus any staged attachments, uploaded
// into the project's directory first) to ProjectView's one-shot auto-send, the
// same hand-off a new project's first message uses. The agent then runs in
// the project's directory.

import type { ChatSessionMode, RunContextSelection } from '@open-design/contracts';
import { uploadProjectFiles } from '../providers/registry';
import { navigate } from '../router';
import { createConversation } from '../state/projects';
import type { ChatAttachment } from '../types';

export interface SendHomePromptToProjectInput {
  projectId: string;
  prompt: string;
  files?: File[];
  sessionMode?: ChatSessionMode;
  runContext?: RunContextSelection | null;
}

export type SendHomePromptToProjectResult =
  | { ok: true; conversationId: string; attachments: ChatAttachment[]; failedUploads: number }
  | { ok: false; reason: 'conversation_failed' | 'nothing_to_send' };

/** sessionStorage keys ProjectView reads for the one-shot first message. */
export function homeAutoSendKeys(projectId: string) {
  return {
    flag: `od:auto-send-first:${projectId}`,
    prompt: `od:auto-send-prompt:${projectId}`,
    attachments: `od:auto-send-attachments:${projectId}`,
    context: `od:auto-send-context:${projectId}`,
    amrGateWitness: `od:auto-send-amr-gate-witness:${projectId}`,
    legacyAmrGateOk: `od:auto-send-amr-gate-ok:${projectId}`,
  };
}

export async function sendHomePromptToProject(
  input: SendHomePromptToProjectInput,
  deps: {
    createConversation?: typeof createConversation;
    uploadProjectFiles?: typeof uploadProjectFiles;
    navigate?: typeof navigate;
    storage?: Pick<Storage, 'setItem' | 'removeItem'> | null;
  } = {},
): Promise<SendHomePromptToProjectResult> {
  const create = deps.createConversation ?? createConversation;
  const upload = deps.uploadProjectFiles ?? uploadProjectFiles;
  const go = deps.navigate ?? navigate;
  const prompt = input.prompt.trim();
  const files = input.files ?? [];
  if (!prompt && files.length === 0) return { ok: false, reason: 'nothing_to_send' };

  const conversation = await create(
    input.projectId,
    undefined,
    input.sessionMode ? { sessionMode: input.sessionMode } : undefined,
  );
  if (!conversation) return { ok: false, reason: 'conversation_failed' };

  let attachments: ChatAttachment[] = [];
  let failedUploads = 0;
  if (files.length > 0) {
    const uploaded = await upload(input.projectId, files);
    attachments = uploaded.uploaded;
    failedUploads = uploaded.failed.length;
  }
  if (!prompt && attachments.length === 0) return { ok: false, reason: 'nothing_to_send' };

  let storage = deps.storage;
  if (storage === undefined) {
    try {
      storage = typeof window === 'undefined' ? null : window.sessionStorage;
    } catch {
      storage = null;
    }
  }
  const keys = homeAutoSendKeys(input.projectId);
  try {
    if (storage) {
      storage.setItem(keys.flag, '1');
      if (prompt) storage.setItem(keys.prompt, prompt);
      else storage.removeItem(keys.prompt);
      if (attachments.length > 0) storage.setItem(keys.attachments, JSON.stringify(attachments));
      else storage.removeItem(keys.attachments);
      const workspaceItems = input.runContext?.workspaceItems ?? [];
      if (input.runContext && workspaceItems.length > 0) {
        storage.setItem(keys.context, JSON.stringify(input.runContext));
      } else {
        storage.removeItem(keys.context);
      }
      storage.removeItem(keys.amrGateWitness);
      storage.removeItem(keys.legacyAmrGateOk);
    }
  } catch {
    // Storage unavailable: the project still opens on the new conversation;
    // the user sends from its composer.
  }

  go({ kind: 'project', projectId: input.projectId, conversationId: conversation.id, fileName: null });
  return { ok: true, conversationId: conversation.id, attachments, failedUploads };
}
