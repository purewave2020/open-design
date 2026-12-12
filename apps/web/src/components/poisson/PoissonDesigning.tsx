/**
 * PoissonDesign "still designing" surfaces (问题文档 #4).
 *
 * - `PoissonDesigningPlaceholder`: the canvas has come in because the run is
 *   writing design files, but there is no page to render yet — a skeleton
 *   window under a sweep of light, "正在设计中", and three pulsing dots.
 * - `PoissonLiveScan`: laid over a live HTML preview while the run is still
 *   writing it — a scan line in the logo's gradient walks down the page.
 */
import { useI18n } from '../../i18n';
import { poissonCopy } from './copy';

export function PoissonDesigningPlaceholder() {
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  return (
    <div className="pd-designing" role="status" aria-live="polite" data-testid="pd-designing-placeholder">
      <div className="pd-designing__window" aria-hidden>
        <div className="pd-designing__bar">
          <span />
          <span />
          <span />
          <i />
        </div>
        <div className="pd-designing__body">
          <div className="pd-designing__side">
            <b />
            <b />
            <b />
          </div>
          <div className="pd-designing__main">
            <b className="is-title" />
            <b className="is-line" />
            <div className="pd-designing__cards">
              <b />
              <b />
              <b />
            </div>
          </div>
        </div>
        <span className="pd-designing__sweep" />
      </div>
      <p className="pd-designing__title">{copy.designingTitle}</p>
      <p className="pd-designing__sub">{copy.designingSubtitle}</p>
      <span className="pd-designing__dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

export function PoissonLiveScan({ badge = true }: { badge?: boolean }) {
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  return (
    <div className="pd-live-layer" data-testid="pd-live-scan" aria-live="polite">
      {badge ? (
        <span className="pd-live-badge pd-live-badge--viewer">
          <span className="pd-live-dot" aria-hidden />
          {copy.liveGenerating}
        </span>
      ) : null}
      <span className="pd-live-scan" aria-hidden />
    </div>
  );
}
