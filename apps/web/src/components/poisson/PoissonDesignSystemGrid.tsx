/**
 * PoissonDesign 设计体系 list (问题文档 #6 / #8): design systems laid out as a
 * grid of cards — no master / detail split and nothing picked by default. A
 * card opens the system's detail (主题 / 组件 / 图形 / 规范).
 *
 * 官方预设 leads with the twenty built-in big-company systems, split into 国外
 * and 国内, with the doc's quick navigation as filters; every other bundled
 * preset stays reachable under 更多风格预设.
 */
import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import type { DesignSystemSummary } from '../../types';
import { RemixIcon } from '../RemixIcon';
import { isUserSystem } from '../design-system-metadata';
import { poissonCopy } from './copy';
import {
  isChineseLocale,
  OFFICIAL_DESIGN_SYSTEM_IDS,
  OFFICIAL_DESIGN_SYSTEMS,
  OFFICIAL_QUICK_NAV,
  type OfficialDesignSystem,
} from './official-design-systems';

export interface PoissonDesignSystemGridProps {
  collection: string;
  /** The systems of the active scope, already narrowed by the search box. */
  systems: DesignSystemSummary[];
  defaultId: string | null;
  onOpen: (system: DesignSystemSummary) => void;
  /** Subtitle for a card that has no curated copy (category / scenario). */
  subtitleFor: (system: DesignSystemSummary) => string;
  statusLabelFor: (system: DesignSystemSummary) => string | null;
}

function SystemCard({
  system,
  title,
  company,
  description,
  status,
  isDefault,
  defaultLabel,
  onOpen,
}: {
  system: DesignSystemSummary;
  title: string;
  company?: string;
  description: string;
  status: string | null;
  isDefault: boolean;
  defaultLabel: string;
  onOpen: () => void;
}) {
  const swatches = (system.swatches ?? []).filter(Boolean).slice(0, 6);
  return (
    <button
      type="button"
      className="pd-dsc"
      data-testid={`pd-ds-card-${system.id}`}
      onClick={onOpen}
      title={title}
    >
      <span className="pd-dsc__cover" aria-hidden>
        {swatches.length > 0 ? (
          swatches.map((color, index) => <span key={`${color}-${index}`} style={{ background: color }} />)
        ) : (
          <span className="pd-dsc__cover-empty"><RemixIcon name="palette-line" size={22} /></span>
        )}
      </span>
      <span className="pd-dsc__body">
        <span className="pd-dsc__head">
          <span className="pd-dsc__title">{title}</span>
          {isDefault ? <span className="pd-dsc__badge is-default">{defaultLabel}</span> : null}
          {status ? <span className="pd-dsc__badge">{status}</span> : null}
        </span>
        {company ? <span className="pd-dsc__company">{company}</span> : null}
        <span className="pd-dsc__desc">{description}</span>
      </span>
    </button>
  );
}

export function PoissonDesignSystemGrid({
  collection,
  systems,
  defaultId,
  onOpen,
  subtitleFor,
  statusLabelFor,
}: PoissonDesignSystemGridProps) {
  const { locale } = useI18n();
  const copy = poissonCopy(locale);
  const zh = isChineseLocale(locale);
  const [quickNav, setQuickNav] = useState<string>('all');
  const [moreOpen, setMoreOpen] = useState(false);

  const byId = useMemo(() => new Map(systems.map((system) => [system.id, system])), [systems]);
  const quickNavIds = useMemo(() => {
    if (quickNav === 'all') return null;
    return new Set(OFFICIAL_QUICK_NAV.find((nav) => nav.id === quickNav)?.ids ?? []);
  }, [quickNav]);

  const renderOfficial = (entry: OfficialDesignSystem) => {
    const system = byId.get(entry.id);
    if (!system) return null;
    return (
      <SystemCard
        key={entry.id}
        system={system}
        title={entry.name}
        company={zh ? entry.company : entry.companyEn}
        description={zh ? entry.highlight : entry.highlightEn}
        status={null}
        isDefault={system.id === defaultId}
        defaultLabel={copy.dsDefault}
        onOpen={() => onOpen(system)}
      />
    );
  };

  const renderGeneric = (system: DesignSystemSummary) => (
    <SystemCard
      key={system.id}
      system={system}
      title={system.title}
      description={(isUserSystem(system) ? system.summary?.trim() : '') || subtitleFor(system)}
      status={statusLabelFor(system)}
      isDefault={system.id === defaultId}
      defaultLabel={copy.dsDefault}
      onOpen={() => onOpen(system)}
    />
  );

  if (collection !== 'official') {
    if (systems.length === 0) {
      return (
        <div className="pd-dsg pd-dsg--empty" data-testid="pd-ds-grid-empty">
          <span className="pd-dsg__empty-mark" aria-hidden><RemixIcon name="palette-line" size={24} /></span>
          <p>{copy.dsEmptyMine}</p>
        </div>
      );
    }
    return (
      <div className="pd-dsg" data-testid="pd-ds-grid">
        <div className="pd-dsg__cards">{systems.map(renderGeneric)}</div>
      </div>
    );
  }

  const visibleOfficial = (region: 'intl' | 'cn') => OFFICIAL_DESIGN_SYSTEMS
    .filter((entry) => entry.region === region && byId.has(entry.id))
    .filter((entry) => !quickNavIds || quickNavIds.has(entry.id));
  const intl = visibleOfficial('intl');
  const cn = visibleOfficial('cn');
  const others = systems.filter((system) => !OFFICIAL_DESIGN_SYSTEM_IDS.has(system.id));

  return (
    <div className="pd-dsg" data-testid="pd-ds-grid">
      <div className="pd-dsg__intro">
        <span className="pd-dsg__intro-title">{copy.dsBuiltinTitle}</span>
      </div>
      <div className="pd-dsg__nav" role="tablist" aria-label={copy.dsQuickNav} data-testid="pd-ds-quicknav">
        <span className="pd-dsg__nav-label">{copy.dsQuickNav}</span>
        {[{ id: 'all', label: copy.dsQuickNavAll, labelEn: copy.dsQuickNavAll }, ...OFFICIAL_QUICK_NAV].map((nav) => (
          <button
            key={nav.id}
            type="button"
            role="tab"
            aria-selected={quickNav === nav.id}
            className={`pd-dsg__chip${quickNav === nav.id ? ' is-active' : ''}`}
            onClick={() => setQuickNav(nav.id)}
          >
            {zh ? nav.label : nav.labelEn}
          </button>
        ))}
      </div>
      {intl.length > 0 ? (
        <section className="pd-dsg__group" aria-label={copy.dsGroupIntl}>
          <h3 className="pd-dsg__group-title">{copy.dsGroupIntl}<span>{intl.length}</span></h3>
          <div className="pd-dsg__cards">{intl.map(renderOfficial)}</div>
        </section>
      ) : null}
      {cn.length > 0 ? (
        <section className="pd-dsg__group" aria-label={copy.dsGroupCn}>
          <h3 className="pd-dsg__group-title">{copy.dsGroupCn}<span>{cn.length}</span></h3>
          <div className="pd-dsg__cards">{cn.map(renderOfficial)}</div>
        </section>
      ) : null}
      {intl.length === 0 && cn.length === 0 ? (
        <p className="pd-dsg__none">{copy.dsNoMatch}</p>
      ) : null}
      {others.length > 0 && quickNav === 'all' ? (
        <section className={`pd-dsg__group pd-dsg__more${moreOpen ? ' is-open' : ''}`}>
          <button
            type="button"
            className="pd-dsg__more-toggle"
            aria-expanded={moreOpen}
            data-testid="pd-ds-more-presets"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <span>{copy.dsMorePresets.replace('{n}', String(others.length))}</span>
            <RemixIcon name={moreOpen ? 'arrow-up-s-line' : 'arrow-down-s-line'} size={16} />
          </button>
          {moreOpen ? <div className="pd-dsg__cards">{others.map(renderGeneric)}</div> : null}
        </section>
      ) : null}
    </div>
  );
}
