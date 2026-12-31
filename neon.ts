import { defineConfig } from '@neon/config/v1';

// Smallest compute only, so the free 100 hours last the month. See docs/ARCHITECTURE.md, section 2.
const postgres = { computeSettings: { autoscalingLimitMinCu: 0.25, autoscalingLimitMaxCu: 0.25 } } as const;

export default defineConfig({
  auth: false,
  branch: (branch) => {
    if (branch.isDefault) return { postgres };
    // New test branches delete themselves after a week.
    return branch.exists ? {} : { postgres, ttl: '7d' };
  },
});
