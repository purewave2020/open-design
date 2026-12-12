/**
 * PoissonDesign brand helpers shared by the i18n layer and data readers.
 *
 * User-facing "OpenDesign" / "Open Design" reads as the PoissonDesign product
 * name. Social handles (@OpenDesignHQ) and lower-case ids / URLs are left
 * alone: the pattern needs a word boundary on both sides and is case-sensitive.
 */
import { poissonLegacyUi } from './flags';

export const POISSON_BRAND = 'PoissonDesign';

const OPEN_DESIGN_BRAND_RE = /\bOpen ?Design\b/g;

export function rebrandText(text: string): string;
export function rebrandText(text: string | null | undefined): string | null | undefined;
export function rebrandText(text: string | null | undefined): string | null | undefined {
  if (typeof text !== 'string' || text.length === 0 || poissonLegacyUi()) return text;
  OPEN_DESIGN_BRAND_RE.lastIndex = 0;
  if (!OPEN_DESIGN_BRAND_RE.test(text)) {
    OPEN_DESIGN_BRAND_RE.lastIndex = 0;
    return text;
  }
  OPEN_DESIGN_BRAND_RE.lastIndex = 0;
  return text.replace(OPEN_DESIGN_BRAND_RE, POISSON_BRAND);
}
