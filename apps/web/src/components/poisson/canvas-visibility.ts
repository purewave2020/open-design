/**
 * PoissonDesign canvas engine on demand (问题文档 #4).
 *
 * A new task keeps the right-hand canvas folded away while the agent is
 * thinking and planning; the canvas comes in the moment the run starts writing
 * design files (HTML / CSS / JS …), and from then on the project has something
 * to show, so the canvas stays.
 */
import { runProgressSteps } from '../../runtime/run-progress';
import type { ChatMessage, ProjectFile } from '../../types';

/** Files the canvas renders or builds pages from. */
const DESIGN_OUTPUT_RE = /\.(html?|css|scss|sass|less|m?js|cjs|jsx|tsx|vue|svelte|svg)$/i;

export function isDesignOutputFile(name: string | null | undefined): boolean {
  return typeof name === 'string' && DESIGN_OUTPUT_RE.test(name.trim());
}

/** When the assistant turn in flight started, or null outside a run. */
export function runStartedAtOf(messages: readonly ChatMessage[], runInFlight: boolean): number | null {
  if (!runInFlight) return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!;
    if (message.role === 'user') return null;
    if (message.role !== 'assistant') continue;
    return message.endedAt ? null : message.startedAt ?? null;
  }
  return null;
}

/**
 * Is the run in flight producing design files? True as soon as a write / edit
 * of one streams in (before it lands on disk), or once a file written since the
 * run started shows up in the listing.
 */
export function runIsWritingDesignFiles(input: {
  messages: ChatMessage[];
  files: readonly ProjectFile[];
  runInFlight: boolean;
}): boolean {
  if (!input.runInFlight) return false;
  const startedAt = runStartedAtOf(input.messages, true);
  if (
    startedAt !== null
    && Number.isFinite(startedAt)
    && input.files.some((file) => file.mtime >= startedAt && isDesignOutputFile(file.name))
  ) {
    return true;
  }
  return runProgressSteps(input.messages).some(
    (step) => (step.category === 'write' || step.category === 'edit') && isDesignOutputFile(step.target),
  );
}

/**
 * Should the canvas stay folded away for now?
 *
 * Only once the file listing is known (or the project was just born from the
 * Home composer and is known to be empty): an existing project opening must
 * not flash its canvas shut while the listing is still on its way.
 */
export function shouldDeferCanvas(input: {
  filesKnown: boolean;
  files: readonly ProjectFile[];
  liveArtifactCount: number;
  writingDesignFiles: boolean;
}): boolean {
  if (!input.filesKnown) return false;
  if (input.writingDesignFiles) return false;
  if (input.liveArtifactCount > 0) return false;
  return !input.files.some((file) => isDesignOutputFile(file.name));
}
