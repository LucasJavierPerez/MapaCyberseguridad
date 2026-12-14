import type { CSSProperties } from 'react';
import { TIER_META } from '../lib/tiers';
import type { Tier } from '../types/incidents';

export function tierStyle(tier: Tier): CSSProperties {
  return { ['--tier' as string]: TIER_META[tier].color };
}

interface TierBadgeProps {
  tier: Tier;
  /** Short form "T1" instead of "Tier 1 · Crítico". */
  compact?: boolean;
}

export function TierBadge({ tier, compact = false }: TierBadgeProps) {
  return (
    <span className="tier-badge" style={tierStyle(tier)}>
      <span className="tier-dot" aria-hidden="true" />
      {compact ? `T${tier}` : TIER_META[tier].badge}
    </span>
  );
}
