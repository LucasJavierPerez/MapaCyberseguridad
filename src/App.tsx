import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock, type Region } from './components/BottomDock';
import { CyberGlobe, type CyberGlobeHandle } from './components/CyberGlobe';
import { IncidentDrawer } from './components/IncidentDrawer';
import { MethodologyModal } from './components/MethodologyModal';
import { SpotlightPanel } from './components/SpotlightPanel';
import { TopHud } from './components/TopHud';
import { ZonePicker } from './components/ZonePicker';
import { useDataset } from './hooks/useDataset';
import { ALL_TIERS, DEFAULT_FILTERS, filterArcs, filterIncidents, monthShare, nextCritical } from './lib/filters';
import { useI18n } from './lib/i18n';
import type { FilterState, Incident, Tier } from './types/incidents';

export default function App() {
  const { t } = useI18n();
  const { dataset, land, error } = useDataset();
  const globeRef = useRef<CyberGlobeHandle>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoneIncidents, setZoneIncidents] = useState<Incident[] | null>(null);
  const [zoneAnchor, setZoneAnchor] = useState<Incident | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  // The globe re-filters on a deferred query so typing never blocks the input.
  const deferredQuery = useDeferredValue(filters.searchQuery);
  const effectiveFilters = useMemo(() => ({ ...filters, searchQuery: deferredQuery }), [filters, deferredQuery]);

  const incidents = dataset?.incidents;
  const clusters = dataset?.clusters;

  const result = useMemo(() => (incidents && clusters ? filterIncidents(incidents, effectiveFilters, clusters) : null), [incidents, clusters, effectiveFilters]);

  const visibleArcs = useMemo(() => (dataset ? filterArcs(dataset.arcs, filters.tiers) : []), [dataset, filters.tiers]);

  const tierCounts = useMemo(() => {
    const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    if (!incidents || !clusters) return counts;
    const all = filterIncidents(incidents, { ...effectiveFilters, tiers: ALL_TIERS }, clusters);
    for (const incident of all.incidents) counts[incident.tier] += 1;
    return counts;
  }, [incidents, clusters, effectiveFilters]);

  const byId = useMemo(() => new Map((incidents ?? []).map((incident) => [incident.id, incident])), [incidents]);

  const byCluster = useMemo(() => {
    const map = new Map<string, Incident[]>();
    for (const incident of incidents ?? []) {
      if (!incident.clusterId) continue;
      const list = map.get(incident.clusterId) ?? [];
      list.push(incident);
      map.set(incident.clusterId, list);
    }
    return map;
  }, [incidents]);

  const featured = useMemo(
    () => (dataset ? dataset.meta.featuredIds.map((id) => byId.get(id)).filter((incident): incident is Incident => incident !== undefined) : []),
    [dataset, byId],
  );

  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;
  const visible = result?.incidents ?? [];

  const counters = useMemo(
    () => ({
      visible: visible.length,
      total: incidents?.length ?? 0,
      countries: new Set(visible.map((incident) => incident.country)).size,
      critical: visible.filter((incident) => incident.tier === 1).length,
      collapsed: result?.collapsedCount ?? 0,
      collapseActive: filters.collapseCascades,
    }),
    [visible, incidents, result, filters.collapseCascades],
  );

  const next = useMemo(() => nextCritical(visible, selectedId), [visible, selectedId]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId(id);
    setHighlightedId(null);
  }, []);

  const handleSelectStandalone = useCallback((id: string) => {
    setZoneIncidents(null);
    setZoneAnchor(null);
    setSelectedId(id);
    setHighlightedId(null);
  }, []);

  const handlePickZone = useCallback((nearby: Incident[], anchor: Incident) => {
    setSelectedId(null);
    setZoneIncidents(nearby);
    setZoneAnchor(anchor);
    setHighlightedId(null);
  }, []);

  const handleFly = useCallback((region: Region) => globeRef.current?.flyTo(region.lat, region.lon, region.distance), []);

  const handleZoomZoneCloser = useCallback(() => {
    if (!zoneAnchor) return;
    globeRef.current?.flyTo(zoneAnchor.lat, zoneAnchor.lon, 1.12);
  }, [zoneAnchor]);

  // Keep active zone synchronized with current filters.
  const activeZone = useMemo(() => {
    if (!zoneIncidents) return null;
    const visibleSet = new Set(visible.map((incident) => incident.id));
    const kept = zoneIncidents.filter((incident) => visibleSet.has(incident.id));
    return kept.length > 0 ? kept : null;
  }, [zoneIncidents, visible]);

  // Escape closes the top-most layer: modal → detail (back to zone if any) → zone → spotlight.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (methodologyOpen) setMethodologyOpen(false);
      else if (selectedId) setSelectedId(null);
      else if (zoneIncidents) {
        setZoneIncidents(null);
        setZoneAnchor(null);
        setHighlightedId(null);
      } else if (spotlightOpen) setSpotlightOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [methodologyOpen, selectedId, zoneIncidents, spotlightOpen]);

  const recentCount = useMemo(() => (incidents ?? []).filter((incident) => Number(incident.date.slice(5, 7)) >= 10).length, [incidents]);

  return (
    <div className="app">
      <div className="backdrop" aria-hidden="true" />
      <CyberGlobe
        ref={globeRef}
        land={land}
        incidents={visible}
        arcs={visibleArcs}
        selected={selected}
        highlightedId={highlightedId}
        autoRotate={autoRotate}
        onSelect={handleSelectStandalone}
        onPickZone={handlePickZone}
      />
      <div className="vignette" aria-hidden="true" />

      {dataset && (
        <>
          <TopHud
            counters={counters}
            query={filters.searchQuery}
            onQueryChange={(searchQuery) => setFilters((current) => ({ ...current, searchQuery }))}
            matches={visible}
            onPick={handleSelectStandalone}
            spotlightOpen={spotlightOpen}
            onToggleSpotlight={() => setSpotlightOpen((open) => !open)}
            onOpenMethodology={() => setMethodologyOpen(true)}
          />

          {spotlightOpen && <SpotlightPanel incidents={featured} selectedId={selectedId} onSelect={handleSelectStandalone} onClose={() => setSpotlightOpen(false)} />}

          {!selected && activeZone && activeZone.length > 1 && (
            <ZonePicker
              incidents={activeZone}
              onSelect={handleSelect}
              onHoverIncident={setHighlightedId}
              onZoomCloser={handleZoomZoneCloser}
              onClose={() => {
                setZoneIncidents(null);
                setZoneAnchor(null);
                setHighlightedId(null);
              }}
            />
          )}

          {selected && (
            <IncidentDrawer
              incident={selected}
              cluster={dataset.clusters.find((cluster) => cluster.id === selected.clusterId) ?? null}
              clusterMembers={selected.clusterId ? (byCluster.get(selected.clusterId) ?? []) : []}
              zoneCount={activeZone?.length ?? 0}
              onBackToZone={activeZone && activeZone.length > 1 ? () => setSelectedId(null) : undefined}
              hasNextCritical={next !== null}
              onNextCritical={() => next && handleSelectStandalone(next.id)}
              onSelect={handleSelect}
              onClose={() => {
                setSelectedId(null);
                setZoneIncidents(null);
                setZoneAnchor(null);
              }}
            />
          )}

          <BottomDock
            filters={filters}
            onFiltersChange={setFilters}
            tierCounts={tierCounts}
            autoRotate={autoRotate}
            onToggleRotate={() => setAutoRotate((value) => !value)}
            onFly={handleFly}
          />

          {methodologyOpen && (
            <MethodologyModal
              meta={dataset.meta}
              recentShare={monthShare(dataset.incidents, [10, 11, 12])}
              recentCount={recentCount}
              onClose={() => setMethodologyOpen(false)}
            />
          )}
        </>
      )}

      {!dataset && (
        <div className="status-screen" role={error ? 'alert' : 'status'}>
          {error ? (
            <>
              <strong>{t.loadErrorTitle}</strong>
              <span>{error}</span>
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                {t.retryBtn}
              </button>
            </>
          ) : (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>{t.loadingText}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
