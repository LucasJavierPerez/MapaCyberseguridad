import { useEffect, useMemo, useRef, useState } from 'react';
import { formatInt } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type { Incident } from '../types/incidents';
import { TierBadge } from './TierBadge';

export interface HudCounters {
  visible: number;
  total: number;
  countries: number;
  critical: number;
  collapsed: number;
  collapseActive: boolean;
}

interface TopHudProps {
  counters: HudCounters;
  query: string;
  onQueryChange: (query: string) => void;
  /** Incidents currently matching the filters, used for the quick-search dropdown. */
  matches: readonly Incident[];
  onPick: (id: string) => void;
  spotlightOpen: boolean;
  onToggleSpotlight: () => void;
  onOpenMethodology: () => void;
}

export function TopHud({ counters, query, onQueryChange, matches, onPick, spotlightOpen, onToggleSpotlight, onOpenMethodology }: TopHudProps) {
  const { lang, setLang, t } = useI18n();
  const [focused, setFocused] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    if (!query.trim()) return [];
    return [...matches].sort((a, b) => a.tier - b.tier || b.score - a.score).slice(0, 7);
  }, [matches, query]);

  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setFocused(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);

  const showList = focused && query.trim().length > 0;

  return (
    <header className="hud-top">
      <div className="hud-brand">
        <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <ellipse cx="16" cy="16" rx="5" ry="12" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
          <path d="M4 16h24M6.5 9.5h19M6.5 22.5h19" stroke="currentColor" strokeWidth="1" opacity="0.45" />
          <circle cx="21.5" cy="11" r="2.6" fill="#ff3b5c" />
        </svg>
        <div>
          <h1>MapaCyberseguridad</h1>
          <p>{t.brandSubtitle}</p>
        </div>
      </div>

      <div className="hud-search" ref={wrapperRef}>
        <svg viewBox="0 0 20 20" className="search-icon" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchAria}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onQueryChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && suggestions[0]) {
              onPick(suggestions[0].id);
              setFocused(false);
            } else if (event.key === 'Escape' && query) {
              event.stopPropagation();
              onQueryChange('');
            }
          }}
        />
        {query && (
          <button type="button" className="search-clear" aria-label={t.clearSearchAria} onClick={() => onQueryChange('')}>
            ×
          </button>
        )}
        {showList && (
          <ul className="search-results" role="listbox">
            {suggestions.length === 0 && <li className="search-empty">{t.searchEmpty}</li>}
            {suggestions.map((incident) => (
              <li key={incident.id} role="option" aria-selected="false">
                <button
                  type="button"
                  onClick={() => {
                    onPick(incident.id);
                    setFocused(false);
                  }}
                >
                  <TierBadge tier={incident.tier} compact />
                  <span className="result-org">{incident.org}</span>
                  <span className="result-country">{incident.country}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="hud-actions">
        <div className="lang-switch" role="group" aria-label={t.langSwitchAria}>
          <button
            type="button"
            className={`lang-btn${lang === 'es' ? ' is-active' : ''}`}
            aria-pressed={lang === 'es'}
            onClick={() => setLang('es')}
          >
            ES
          </button>
          <button
            type="button"
            className={`lang-btn${lang === 'en' ? ' is-active' : ''}`}
            aria-pressed={lang === 'en'}
            onClick={() => setLang('en')}
          >
            EN
          </button>
        </div>
        <button type="button" className={`btn${spotlightOpen ? ' is-active' : ''}`} aria-pressed={spotlightOpen} onClick={onToggleSpotlight}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 2.5l2.3 4.9 5.2.7-3.8 3.7.9 5.2L10 14.4l-4.6 2.6.9-5.2L2.5 8.1l5.2-.7z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <span>{t.spotlightBtn}</span>
        </button>
        <button type="button" className="btn" onClick={onOpenMethodology}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="7.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 9v5M10 6.2v.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
          <span>{t.methodologyBtn}</span>
        </button>
      </div>

      <dl className="hud-counters" aria-live="polite">
        <div className="counter">
          <dt>{t.counterIncidents}</dt>
          <dd>
            {formatInt(counters.visible, lang)}
            <small> / {formatInt(counters.total, lang)}</small>
          </dd>
        </div>
        <div className="counter">
          <dt>{t.counterCountries}</dt>
          <dd>{formatInt(counters.countries, lang)}</dd>
        </div>
        <div className="counter counter-critical">
          <dt>{t.counterCritical}</dt>
          <dd>{formatInt(counters.critical, lang)}</dd>
        </div>
        {counters.collapseActive && (
          <div className="counter counter-collapsed">
            <dt>{t.counterCollapsed}</dt>
            <dd>+{formatInt(counters.collapsed, lang)}</dd>
          </div>
        )}
      </dl>
    </header>
  );
}
