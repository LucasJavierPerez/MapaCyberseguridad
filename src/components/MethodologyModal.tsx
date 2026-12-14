import { useEffect, useRef } from 'react';
import { formatInt } from '../lib/format';
import { TIER_META } from '../lib/tiers';
import type { DatasetMeta, Tier } from '../types/incidents';
import { TierBadge } from './TierBadge';

interface MethodologyModalProps {
  meta: DatasetMeta;
  /** Share (0–1) of incidents dated Oct–Dec. */
  recentShare: number;
  recentCount: number;
  onClose: () => void;
}

const POINTS: ReadonlyArray<{ group: string; items: ReadonlyArray<[string, string]> }> = [
  {
    group: 'Sector crítico',
    items: [
      ['Salud (hospitales, clínicas)', '+3'],
      ['Energía, agua y servicios públicos', '+3'],
      ['Transporte crítico (aeropuertos, trenes, puertos)', '+2'],
      ['Sector financiero', '+2'],
      ['Gobierno nacional, justicia, defensa', '+2'],
      ['Sector público local, municipios, universidades', '+1'],
    ],
  },
  {
    group: 'Escala e impacto',
    items: [
      ['Escala masiva (≥ 1 M de registros, ≥ €10 M o "millones")', '+4'],
      ['Escala alta (≥ 50 K registros o "decenas de miles")', '+2'],
      ['Paro operativo (sistemas caídos, servicios suspendidos)', '+2'],
      ['Ransomware o extorsión', '+2'],
      ['Datos sensibles (salud, pasaportes, cuentas, biometría)', '+2'],
    ],
  },
  {
    group: 'Efecto cascada',
    items: [['Proveedor o tercero compartido con múltiples víctimas', '+2']],
  },
  {
    group: 'Atenuantes',
    items: [
      ['Solo defacement (contenido no autorizado en un sitio web)', '−3'],
      ['Impacto limitado o preventivo ("sin evidencia", "breve")', '−2'],
      ['No confirmado ("presunto", "alegado") con puntaje bajo', '−1'],
    ],
  },
];

export function MethodologyModal({ meta, recentShare, recentCount, onClose }: MethodologyModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const percent = Math.round(recentShare * 100);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <div className="modal-backdrop" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal glass" role="dialog" aria-modal="true" aria-labelledby="methodology-title">
        <div className="panel-head">
          <div>
            <h2 id="methodology-title">Metodología</h2>
            <p>Cómo se clasifican y se muestran los incidentes</p>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" aria-label="Cerrar metodología" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-scroll">
          <section>
            <h3>Fuente y alcance</h3>
            <p>
              Los {formatInt(meta.totalIncidents)} incidentes de {formatInt(meta.countriesCount)} países provienen de la cronología pública de{' '}
              <a href={meta.source} target="_blank" rel="noopener noreferrer">
                konbriefing.com
              </a>{' '}
              (generado el {meta.generatedAt}). Las coordenadas son aproximadas: se ubican por localidad o país y no representan la dirección exacta de la
              víctima. El Tier es una heurística automática pensada para priorizar la lectura, no una evaluación oficial de severidad.
            </p>
          </section>

          <section>
            <h3>Los 4 Tiers</h3>
            <ul className="tier-legend">
              {([1, 2, 3, 4] as Tier[]).map((tier) => (
                <li key={tier}>
                  <TierBadge tier={tier} />
                  <span className="tier-range">{TIER_META[tier].range}</span>
                  <span className="tier-count">{formatInt(meta.tierCounts[String(tier) as '1' | '2' | '3' | '4'])} incidentes</span>
                </li>
              ))}
            </ul>
            <p className="muted">
              En el globo: T1 = columna alta con anillo pulsante, T2 = columna media, T3 = nodo compacto, T4 = micropunto tenue para no ensuciar el mapa.
            </p>
          </section>

          <section>
            <h3>Criterios de puntuación</h3>
            <p>
              El puntaje suma <strong>sector crítico + escala + paro operativo + cascada</strong> y resta <strong>atenuantes</strong>. Con ese total se asigna el
              Tier.
            </p>
            <div className="criteria">
              {POINTS.map((block) => (
                <div key={block.group} className="criteria-block">
                  <h4>{block.group}</h4>
                  <ul>
                    {block.items.map(([label, value]) => (
                      <li key={label}>
                        <span>{label}</span>
                        <b className={value.startsWith('−') ? 'neg' : 'pos'}>{value}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="callout">
            <h3>Sesgo de cobertura reciente</h3>
            <p>
              El <strong>{percent}%</strong> de los incidentes ({formatInt(recentCount)} de {formatInt(meta.totalIncidents)}) corresponde a octubre, noviembre y
              diciembre. No significa que los ataques hayan crecido en esa proporción: la fuente documenta con mucho más detalle lo reciente, y los meses
              anteriores están subrepresentados. <strong>No leas este mapa como una tendencia temporal</strong>, sino como una foto de lo mejor documentado.
            </p>
          </section>

          <section className="callout">
            <h3>Por qué existe "Agrupar cascadas"</h3>
            <p>
              Un solo evento puede generar decenas de entradas. Por ejemplo, un ransomware sobre el proveedor compartido <em>Program Consultores S.A.</em> dejó
              fuera de línea a municipios de toda Argentina y aparece como decenas de incidentes separados, lo que infla el conteo del país.
            </p>
            <p>
              Al activar <strong>Agrupar cascadas</strong> se conserva únicamente el incidente de origen de cada cascada y se ocultan sus víctimas; el contador
              superior indica cuántas quedaron agrupadas. Los arcos animados siguen mostrando hacia dónde se propagó el efecto dominó.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
