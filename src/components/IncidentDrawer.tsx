import { useEffect, useRef } from 'react';
import { formatEuro, formatRecords } from '../lib/format';
import { CONFIRMATION_LABEL, TIER_META, formatMonth } from '../lib/tiers';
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const { metrics } = incident;
  const hasMetrics = metrics.recordsExposed !== null || metrics.financialLossEur !== null || metrics.downtime;
  const rootId = cluster?.rootIncidentId ?? clusterMembers.find((member) => member.clusterRole === 'root')?.id ?? null;
  const others = clusterMembers.filter((member) => member.id !== incident.id);
  const isRoot = rootId === incident.id;
  const affected = cluster?.affectedCount ?? clusterMembers.length;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [incident.id]);

  return (
    <aside className="drawer glass" style={tierStyle(incident.tier)} aria-label={`Detalle de ${incident.org}`}>
      {zoneCount > 1 && onBackToZone && (
        <div className="drawer-backbar">
          <button type="button" className="drawer-back-btn" onClick={onBackToZone}>
            ← Volver a la zona ({zoneCount} incidentes)
          </button>
        </div>
      )}
      <div className="drawer-head">
        <div className="drawer-badges">
          <TierBadge tier={incident.tier} />
          <span className={`status status-${incident.confirmation}`}>{CONFIRMATION_LABEL[incident.confirmation]}</span>
        </div>
        <button type="button" className="icon-btn" aria-label="Cerrar detalle" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="drawer-scroll" ref={scrollRef}>
        <h2 className="drawer-org">{incident.org}</h2>
        <p className="drawer-where">
          {incident.country} · {incident.location} · {formatMonth(incident.date)}
        </p>

        <h3 className="drawer-title">{incident.title}</h3>
        <p className="drawer-summary">{incident.summary}</p>

        <div className="tag-groups">
          <TagRow label="Sector" tags={incident.sectors} />
          <TagRow label="Vectores" tags={incident.vectors} />
          <TagRow label="Tríada CIA" tags={incident.cia} />
        </div>

        {hasMetrics && (
          <div className="metrics">
            {metrics.recordsExposed !== null && (
              <div className="metric">
                <span className="metric-value">{formatRecords(metrics.recordsExposed)}</span>
                <span className="metric-label">Registros expuestos</span>
              </div>
            )}
            {metrics.financialLossEur !== null && (
              <div className="metric">
                <span className="metric-value">{formatEuro(metrics.financialLossEur)}</span>
                <span className="metric-label">Pérdida estimada</span>
              </div>
            )}
            {metrics.downtime && (
              <div className="metric">
                <span className="metric-value metric-downtime">Caída operativa</span>
                <span className="metric-label">Servicios interrumpidos</span>
              </div>
            )}
          </div>
        )}

        {incident.clusterId && (
          <section className="cascade" aria-label="Efecto dominó">
            <h4>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 14l4-8 3 5 3-9 4 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Efecto dominó · {isRoot ? 'origen de la cascada' : 'víctima de la cascada'}
            </h4>
            <p className="cascade-name">{cluster?.name ?? 'Cascada por proveedor compartido'}</p>
            {cluster?.description && <p className="cascade-desc">{cluster.description}</p>}
            <p className="cascade-count">
              <strong>{affected}</strong> organizaciones afectadas
            </p>
            {others.length > 0 && (
              <ul className="cascade-list">
                {others.map((member) => (
                  <li key={member.id}>
                    <button type="button" onClick={() => onSelect(member.id)}>
                      <span className="cascade-dot" style={{ background: TIER_META[member.tier].color }} aria-hidden="true" />
                      <span className="cascade-org">{member.org}</span>
                      {member.id === rootId && <span className="cascade-root">Origen</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {incident.sources.length > 0 && (
          <section className="sources" aria-label="Fuentes">
            <h4>Fuentes</h4>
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
          <button type="button" className="btn btn-primary" onClick={onNextCritical}>
            Siguiente crítico →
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
          <span className="tag" key={tag}>
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
