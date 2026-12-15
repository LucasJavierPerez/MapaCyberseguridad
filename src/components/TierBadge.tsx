import type { CSSProperties } from 'react';
import { useI18n } from '../lib/i18n';
import { TIER_META, getTierMeta } from '../lib/tiers';
import type { Tier } from '../types/incidents';

export function tierStyle(tier: Tier): CSSProperties {
  return { ['--tier' as string]: TIER_META[tier].color };
}

interface TierBadgeProps {
  tier: Tier;
  /** Short form "T1" instead of "Tier 1 · Crítico" / "Tier 1 · Critical". */
  compact?: boolean;
}

export function TierBadge({ tier, compact = false }: TierBadgeProps) {
  const { lang } = useI18n();
  const meta = getTierMeta(tier, lang);
  return (
    <span className="tier-badge" style={tierStyle(tier)}>
      <span className="tier-dot" aria-hidden="true" />
      {compact ? `T${tier}` : meta.badge}
    </span>
  );
}
