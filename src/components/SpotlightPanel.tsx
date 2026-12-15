import { useI18n } from '../lib/i18n';
import type { Incident } from '../types/incidents';
import { TierBadge } from './TierBadge';

interface SpotlightPanelProps {
  incidents: readonly Incident[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/** Curated list of the 12 featured cases. */
export function SpotlightPanel({ incidents, selectedId, onSelect, onClose }: SpotlightPanelProps) {
  const { t } = useI18n();

  return (
    <aside className="spotlight glass" aria-label={t.spotlightAria}>
      <div className="panel-head">
        <div>
          <h2>{t.spotlightTitle}</h2>
          <p>{t.spotlightSubtitle(incidents.length)}</p>
        </div>
        <button type="button" className="icon-btn" aria-label={t.spotlightCloseAria} onClick={onClose}>
          ×
        </button>
      </div>
      <ol className="spotlight-list">
        {incidents.map((incident, index) => (
          <li key={incident.id}>
            <button type="button" className={incident.id === selectedId ? 'is-selected' : undefined} onClick={() => onSelect(incident.id)}>
              <span className="spotlight-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="spotlight-body">
                <span className="spotlight-org">{incident.org}</span>
                <span className="spotlight-title">{incident.title}</span>
                <span className="spotlight-meta">
                  <TierBadge tier={incident.tier} compact />
                  <span>{incident.country}</span>
                  {incident.clusterId && <span className="cascade-tag">{t.spotlightCascadeTag}</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}
