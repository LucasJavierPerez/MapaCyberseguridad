import { useMemo, useState } from 'react';
import { countZoneTiers, zoneTitle } from '../lib/proximity';
import { ALL_TIERS } from '../lib/filters';
import { TIER_META, formatMonth } from '../lib/tiers';
import type { Incident, Tier } from '../types/incidents';
import { tierStyle } from './TierBadge';

interface ZonePickerProps {
  incidents: readonly Incident[];
  onSelect: (id: string) => void;
  onHoverIncident: (id: string | null) => void;
  onZoomCloser: () => void;
  onClose: () => void;
}

export function ZonePicker({ incidents, onSelect, onHoverIncident, onZoomCloser, onClose }: ZonePickerProps) {
  const [tierFilter, setTierFilter] = useState<Tier | 'all'>('all');
  const [query, setQuery] = useState('');

  const tierCounts = useMemo(() => countZoneTiers(incidents), [incidents]);
  const title = useMemo(() => zoneTitle(incidents), [incidents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((incident) => {
      if (tierFilter !== 'all' && incident.tier !== tierFilter) return false;
      if (!q) return true;
      return `${incident.org} ${incident.country} ${incident.location} ${incident.title} ${incident.sectors.join(' ')}`.toLowerCase().includes(q);
    });
  }, [incidents, tierFilter, query]);

  return (
    <aside className="zone-picker glass" aria-label={`Incidentes concentrados en ${title}`}>
      <div className="panel-head">
        <div>
          <span className="zone-kicker">Zona concentrada</span>
          <h2>{title}</h2>
          <p>
            <strong>{incidents.length}</strong> incidentes cercanos · ordenados por criticidad
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Cerrar selector de zona" onClick={onClose}>
          ×
        </button>
      </div>

      <div className="zone-toolbar">
        <div className="zone-tiers" role="group" aria-label="Filtrar zona por Tier">
          <button
            type="button"
            className={`zone-chip${tierFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => setTierFilter('all')}
          >
            Todos <span>{incidents.length}</span>
          </button>
          {ALL_TIERS.filter((tier) => tierCounts[tier] > 0).map((tier) => (
            <button
              key={tier}
              type="button"
              className={`zone-chip zone-chip-tier${tierFilter === tier ? ' is-active' : ''}`}
              style={tierStyle(tier)}
              onClick={() => setTierFilter(tierFilter === tier ? 'all' : tier)}
            >
              <span className="tier-dot" aria-hidden="true" />
              T{tier} <span>{tierCounts[tier]}</span>
            </button>
          ))}
        </div>

        <button type="button" className="zone-zoom-btn" onClick={onZoomCloser} title="Acercar la cámara para separar los nodos en el globo">
          + Acercar
        </button>
      </div>

      {incidents.length > 8 && (
        <div className="zone-search">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar en esta zona..."
            aria-label="Filtrar incidentes en esta zona"
          />
        </div>
      )}

      <ul className="zone-list" onMouseLeave={() => onHoverIncident(null)}>
        {filtered.map((incident) => (
          <li key={incident.id}>
            <button
              type="button"
              className="zone-item"
              onMouseEnter={() => onHoverIncident(incident.id)}
              onFocus={() => onHoverIncident(incident.id)}
              onClick={() => {
                onHoverIncident(null);
                onSelect(incident.id);
              }}
            >
              <span className="zone-dot" style={{ background: TIER_META[incident.tier].color }} aria-hidden="true" />
              <div className="zone-item-body">
                <div className="zone-item-top">
                  <span className="zone-item-org">{incident.org}</span>
                  <span className="zone-item-tier" style={{ color: TIER_META[incident.tier].color }}>
                    T{incident.tier}
                  </span>
                </div>
                <span className="zone-item-title">{incident.title}</span>
                <span className="zone-item-meta">
                  {incident.country} · {incident.sectors[0]} · {formatMonth(incident.date)}
                </span>
              </div>
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="zone-empty">Ningún incidente coincide con ese filtro.</li>}
      </ul>
    </aside>
  );
}
