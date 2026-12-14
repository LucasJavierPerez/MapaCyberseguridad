import { useEffect, useState } from 'react';
import type { Dataset, WorldLand } from '../types/incidents';

interface DatasetState {
  dataset: Dataset | null;
  land: WorldLand | null;
  error: string | null;
}

async function fetchJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, { signal });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** Loads the incident dataset and the land geometry once. */
export function useDataset(): DatasetState {
  const [state, setState] = useState<DatasetState>({ dataset: null, land: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchJson<Dataset>('data/incidents.json', controller.signal), fetchJson<WorldLand>('data/world-land.json', controller.signal)])
      .then(([dataset, land]) => setState({ dataset, land, error: null }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setState({ dataset: null, land: null, error: cause instanceof Error ? cause.message : 'Error desconocido' });
      });
    return () => controller.abort();
  }, []);

  return state;
}
