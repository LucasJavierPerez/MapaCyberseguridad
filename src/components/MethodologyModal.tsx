import { useEffect, useRef } from 'react';
import { formatInt } from '../lib/format';
import { useI18n } from '../lib/i18n';
import { getTierMeta } from '../lib/tiers';
import type { DatasetMeta, Tier } from '../types/incidents';
import { TierBadge } from './TierBadge';

interface MethodologyModalProps {
  meta: DatasetMeta;
  /** Share (0–1) of incidents dated Oct–Dec. */
  recentShare: number;
  recentCount: number;
  onClose: () => void;
}

export function MethodologyModal({ meta, recentShare, recentCount, onClose }: MethodologyModalProps) {
  const { lang, t } = useI18n();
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
            <h2 id="methodology-title">{t.methodologyTitle}</h2>
            <p>{t.methodologySubtitle}</p>
          </div>
          <button ref={closeRef} type="button" className="icon-btn" aria-label={t.methodologyCloseAria} onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-scroll">
          <section>
            <h3>{t.methodologySourceHeading}</h3>
            <p>
              {t.methodologySourceP1(formatInt(meta.totalIncidents, lang), formatInt(meta.countriesCount, lang))}
              <a href={meta.source} target="_blank" rel="noopener noreferrer">
                konbriefing.com
              </a>
              {t.methodologySourceP2(meta.generatedAt)}
            </p>
          </section>

          <section>
            <h3>{t.methodologyTiersHeading}</h3>
            <ul className="tier-legend">
              {([1, 2, 3, 4] as Tier[]).map((tier) => (
                <li key={tier}>
                  <TierBadge tier={tier} />
                  <span className="tier-range">{getTierMeta(tier, lang).range}</span>
                  <span className="tier-count">
                    {formatInt(meta.tierCounts[String(tier) as '1' | '2' | '3' | '4'], lang)} {t.methodologyIncidentsSuffix}
                  </span>
                </li>
              ))}
            </ul>
            <p className="muted">{t.methodologyGlobeLegend}</p>
          </section>

          <section>
            <h3>{t.methodologyScoringHeading}</h3>
            <p>
              {t.methodologyScoringIntroA}
              <strong>{t.methodologyScoringIntroBold1}</strong>
              {t.methodologyScoringIntroB}
              <strong>{t.methodologyScoringIntroBold2}</strong>
              {t.methodologyScoringIntroC}
            </p>
            <div className="criteria">
              {t.methodologyPoints.map((block) => (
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
            <h3>{t.methodologyBiasHeading}</h3>
            <p>
              {t.methodologyBiasP1}
              <strong>{percent}%</strong>
              {t.methodologyBiasP2(formatInt(recentCount, lang), formatInt(meta.totalIncidents, lang))}
              <strong>{t.methodologyBiasBold}</strong>
              {t.methodologyBiasP3}
            </p>
          </section>

          <section className="callout">
            <h3>{t.methodologyCascadeHeading}</h3>
            <p>
              {t.methodologyCascadeP1A}
              <em>Program Consultores S.A.</em>
              {t.methodologyCascadeP1B}
            </p>
            <p>
              {t.methodologyCascadeP2A}
              <strong>{t.methodologyCascadeP2Bold}</strong>
              {t.methodologyCascadeP2B}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
