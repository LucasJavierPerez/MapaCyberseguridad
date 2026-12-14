import { ALL_TIERS } from '../lib/filters';
import { CIA_OPTIONS, TIER_META } from '../lib/tiers';
import type { CiaFilter, FilterState, Tier } from '../types/incidents';
import { tierStyle } from './TierBadge';

export interface Region {
  id: string;
  label: string;
  lat: number;
  lon: number;
  distance: number;
}

export const REGIONS: readonly Region[] = [
  { id: 'global', label: 'Global', lat: 18, lon: -35, distance: 4.2 },
  { id: 'latam', label: 'LatAm / AR', lat: -30, lon: -62, distance: 2.9 },
  { id: 'usa', label: 'EE. UU.', lat: 39, lon: -98, distance: 3.0 },
  { id: 'europe', label: 'Europa', lat: 50, lon: 12, distance: 2.8 },
  { id: 'apac', label: 'Asia-Pacífico', lat: 20, lon: 118, distance: 3.4 },
];

interface BottomDockProps {
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  tierCounts: Record<Tier, number>;
  autoRotate: boolean;
  onToggleRotate: () => void;
  onFly: (region: Region) => void;
}

export function BottomDock({ filters, onFiltersChange, tierCounts, autoRotate, onToggleRotate, onFly }: BottomDockProps) {
  const toggleTier = (tier: Tier) => {
    const active = filters.tiers.includes(tier);
    const tiers = active ? filters.tiers.filter((t) => t !== tier) : ALL_TIERS.filter((t) => t === tier || filters.tiers.includes(t));
    onFiltersChange({ ...filters, tiers });
  };

  const ciaChoices: ReadonlyArray<{ value: CiaFilter; label: string }> = [
    { value: 'all', label: 'Todas' },
    ...CIA_OPTIONS.map((value) => ({ value, label: value })),
  ];

  return (
    <footer className="dock" aria-label="Controles del mapa">
      <div className="dock-row">
        <div className="dock-group" role="group" aria-label="Filtrar por Tier">
          <span className="dock-label">Tier</span>
          {ALL_TIERS.map((tier) => {
            const active = filters.tiers.includes(tier);
            return (
              <button
                key={tier}
                type="button"
                className={`chip tier-chip-btn${active ? ' is-active' : ''}`}
                style={tierStyle(tier)}
                aria-pressed={active}
                title={`${TIER_META[tier].badge} · ${TIER_META[tier].range}`}
                onClick={() => toggleTier(tier)}
              >
                <span className="tier-dot" aria-hidden="true" />
                <span>T{tier}</span>
                <span className="chip-label">{TIER_META[tier].label}</span>
                <span className="chip-count">{tierCounts[tier]}</span>
              </button>
            );
          })}
        </div>

        <div className="dock-group" role="group" aria-label="Cascadas">
          <span className="dock-label">Cascadas</span>
          <button
            type="button"
            className={`chip${filters.onlyCascades ? ' is-active' : ''}`}
            aria-pressed={filters.onlyCascades}
            onClick={() => onFiltersChange({ ...filters, onlyCascades: !filters.onlyCascades })}
          >
            Solo cascadas
          </button>
          <button
            type="button"
            className={`chip${filters.collapseCascades ? ' is-active' : ''}`}
            aria-pressed={filters.collapseCascades}
            title="Muestra solo el origen de cada cascada y oculta sus víctimas"
            onClick={() => onFiltersChange({ ...filters, collapseCascades: !filters.collapseCascades })}
          >
            Agrupar cascadas
          </button>
        </div>

        <button type="button" className={`chip chip-rotate${autoRotate ? '' : ' is-paused'}`} aria-pressed={!autoRotate} onClick={onToggleRotate}>
          {autoRotate ? (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M6 4.5v11M14 4.5v11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M6.5 4.5l9 5.5-9 5.5z" fill="currentColor" />
            </svg>
          )}
          <span>{autoRotate ? 'Pausar giro' : 'Reanudar giro'}</span>
        </button>
      </div>

      <div className="dock-row">
        <div className="dock-group" role="group" aria-label="Tríada CIA">
          <span className="dock-label">CIA</span>
          {ciaChoices.map((choice) => (
            <button
              key={choice.value}
              type="button"
              className={`chip${filters.ciaFilter === choice.value ? ' is-active' : ''}`}
              aria-pressed={filters.ciaFilter === choice.value}
              onClick={() => onFiltersChange({ ...filters, ciaFilter: choice.value })}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <div className="dock-group" role="group" aria-label="Vuelo de cámara">
          <span className="dock-label">Cámara</span>
          {REGIONS.map((region) => (
            <button key={region.id} type="button" className="chip chip-region" onClick={() => onFly(region)}>
              {region.label}
            </button>
          ))}
        </div>

      </div>
    </footer>
  );
}
