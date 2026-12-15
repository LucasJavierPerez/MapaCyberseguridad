import { useEffect, useRef } from 'react';
import { formatEuro, formatRecords } from '../lib/format';
import { translateCia, translateCluster, translateSector, translateVector, useI18n } from '../lib/i18n';
import { TIER_META, formatMonth, getConfirmationLabel } from '../lib/tiers';
import type { Cluster, Incident } from '../types/incidents';
import { TierBadge, tierStyle } from './TierBadge';

interface IncidentDrawerProps {
  incident: Incident;
  cluster: Cluster | null;
  /** Every incident that shares this incident's cluster id (including itself). */
  clusterMembers: readonly Incident[];
  zoneCount?: number;
  onBackToZone?: () => void;
  hasNextCritical: boolean;
  onNextCritical: () => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function IncidentDrawer({
  incident,
  cluster,
  clusterMembers,
  zoneCount = 0,
  onBackToZone,
  hasNextCritical,
  onNextCritical,
  onSelect,
  onClose,
}: IncidentDrawerProps) {
  const { lang, t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { metrics } = incident;
  const hasMetrics = metrics.recordsExposed !== null || metrics.financialLossEur !== null || metrics.downtime;
  const rootId = cluster?.rootIncidentId ?? clusterMembers.find((member) => member.clusterRole === 'root')?.id ?? null;
  const others = clusterMembers.filter((member) => member.id !== incident.id);
  const isRoot = rootId === incident.id;
  const affected = cluster?.affectedCount ?? clusterMembers.length;
  const clusterText = cluster ? translateCluster(cluster.id, cluster.name, cluster.description, lang) : null;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [incident.id]);

  return (
    <aside className="drawer glass" style={tierStyle(incident.tier)} aria-label={t.drawerDetailAria(incident.org)}>
      {zoneCount > 1 && onBackToZone && (
        <div className="drawer-backbar">
          <button type="button" className="drawer-back-btn" onClick={onBackToZone}>
            {t.drawerBackToZone(zoneCount)}
          </button>
        </div>
      )}
      <div className="drawer-head">
        <div className="drawer-badges">
          <TierBadge tier={incident.tier} />
          <span className={`status status-${incident.confirmation}`}>{getConfirmationLabel(incident.confirmation, lang)}</span>
        </div>
        <button type="button" className="icon-btn" aria-label={t.drawerCloseAria} onClick={onClose}>
          ×
        </button>
      </div>

      <div className="drawer-scroll" ref={scrollRef}>
        <h2 className="drawer-org">{incident.org}</h2>
        <p className="drawer-where">
          {incident.country} · {incident.location} · {formatMonth(incident.date, lang)}
        </p>

        <h3 className="drawer-title">{incident.title}</h3>
        <p className="drawer-summary">{incident.summary}</p>

        <div className="tag-groups">
          <TagRow label={t.tagSector} tags={incident.sectors.map((s) => translateSector(s, lang))} />
          <TagRow label={t.tagVectors} tags={incident.vectors.map((v) => translateVector(v, lang))} />
          <TagRow label={t.tagCia} tags={incident.cia.map((c) => translateCia(c, lang))} />
        </div>

        {hasMetrics && (
          <div className="metrics">
            {metrics.recordsExposed !== null && (
              <div className="metric">
                <span className="metric-value">{formatRecords(metrics.recordsExposed, lang)}</span>
                <span className="metric-label">{t.metricRecords}</span>
              </div>
            )}
            {metrics.financialLossEur !== null && (
              <div className="metric">
                <span className="metric-value">{formatEuro(metrics.financialLossEur, lang)}</span>
                <span className="metric-label">{t.metricLoss}</span>
              </div>
            )}
            {metrics.downtime && (
              <div className="metric">
                <span className="metric-value metric-downtime">{t.metricDowntimeValue}</span>
                <span className="metric-label">{t.metricDowntimeLabel}</span>
              </div>
            )}
          </div>
        )}

        {incident.clusterId && (
          <section className="cascade" aria-label={t.cascadeAria}>
            <h4>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 14l4-8 3 5 3-9 4 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {t.cascadeHeading(isRoot)}
            </h4>
            <p className="cascade-name">{clusterText?.name ?? t.cascadeFallbackName}</p>
            {clusterText?.description && <p className="cascade-desc">{clusterText.description}</p>}
            <p className="cascade-count">
              <strong>{affected}</strong> {t.cascadeAffectedSuffix}
            </p>
            {others.length > 0 && (
              <ul className="cascade-list">
                {others.map((member) => (
                  <li key={member.id}>
                    <button type="button" onClick={() => onSelect(member.id)}>
                      <span className="cascade-dot" style={{ background: TIER_META[member.tier].color }} aria-hidden="true" />
                      <span className="cascade-org">{member.org}</span>
                      {member.id === rootId && <span className="cascade-root">{t.cascadeOriginBadge}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {incident.sources.length > 0 && (
          <section className="sources" aria-label={t.sourcesHeading}>
            <h4>{t.sourcesHeading}</h4>
            <ul>
              {incident.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.label || source.url}
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="M8 5H5v10h10v-3M11 4h5v5M16 4l-7 7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {hasNextCritical && (
        <div className="drawer-foot">
          <button type="button" className="btn-next" onClick={onNextCritical}>
            {t.nextCriticalBtn}
          </button>
        </div>
      )}
    </aside>
  );
}

function TagRow({ label, tags }: { label: string; tags: readonly string[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="tag-row">
      <span className="tag-label">{label}</span>
      <div className="tags">
        {tags.map((tag) => (
          <span key={tag} className="tag">
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
