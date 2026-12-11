import type { ManualEditPatch } from './types';

/**
 * Manual-edit targets inside HTML fragments that a prototype loads at runtime.
 *
 * Prototypes follow the host's source layout: `index.html` is an empty shell
 * and each module's markup lives in `src/modules/<name>/<name>.html`, fetched
 * by `src/core/template.js` and inserted after load. Those nodes never exist in
 * the previewed file's source, so the srcDoc source-path annotation cannot
 * reach them and the edit bridge could only ever select the shell's mount
 * point. The edit bridge therefore tags fragment nodes as they are fetched:
 *
 *   data-od-source-file="src/modules/weather/weather.html"
 *   data-od-source-path="src/modules/weather/weather.html::path-0-1"
 *
 * The fragment path in the id is relative to the previewed HTML file's
 * directory (that is all the iframe can know); the host resolves it to a
 * project path and reads/writes the fragment file instead of the HTML file.
 * The local id (`path-…`) indexes the fragment parsed the same way
 * `applyManualEditPatch` parses a non-document source (body children).
 */
export const MANUAL_EDIT_FRAGMENT_FILE_ATTR = 'data-od-source-file';
export const MANUAL_EDIT_FRAGMENT_ID_SEPARATOR = '::';

const FRAGMENT_FILE_PATTERN = /\.html?$/i;
const FRAGMENT_LOCAL_ID_PATTERN = /^path(?:-\d+)+$/;

export interface ManualEditFragmentTargetId {
  /** Fragment path relative to the previewed HTML file's directory. */
  file: string;
  /** `path-…` id of the element inside the fragment source. */
  localId: string;
}

export function manualEditFragmentTargetId(file: string, localId: string): string {
  return `${file}${MANUAL_EDIT_FRAGMENT_ID_SEPARATOR}${localId}`;
}

export function parseManualEditFragmentTargetId(id: string): ManualEditFragmentTargetId | null {
  if (typeof id !== 'string') return null;
  const index = id.lastIndexOf(MANUAL_EDIT_FRAGMENT_ID_SEPARATOR);
  if (index <= 0) return null;
  const file = id.slice(0, index);
  const localId = id.slice(index + MANUAL_EDIT_FRAGMENT_ID_SEPARATOR.length);
  if (!FRAGMENT_FILE_PATTERN.test(file) || !FRAGMENT_LOCAL_ID_PATTERN.test(localId)) return null;
  return { file, localId };
}

/**
 * Resolve a fragment path reported by the preview (relative to the previewed
 * file's directory) to a project-relative path. Returns null for anything that
 * would leave the project root or is not an HTML file.
 */
export function resolveManualEditFragmentFile(ownerFileName: string, relativeFile: string): string | null {
  const ownerSlash = ownerFileName.lastIndexOf('/');
  const parts = ownerSlash >= 0 ? ownerFileName.slice(0, ownerSlash).split('/').filter(Boolean) : [];
  for (const part of relativeFile.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  if (parts.length === 0) return null;
  const resolved = parts.join('/');
  return FRAGMENT_FILE_PATTERN.test(resolved) ? resolved : null;
}

/** Re-target an element patch at the fragment-local id before applying it to the fragment source. */
export function localizeManualEditPatch(patch: ManualEditPatch, localId: string): ManualEditPatch {
  if (!('id' in patch)) return patch;
  return { ...patch, id: localId };
}
