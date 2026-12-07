export interface StrategyContext {
  tvlUsd: number;
  change7d: number | null;
  ageDays: number | null;
  category: string | null;
  chain: string | null;
}

export type RiskBand = 'conservative' | 'balanced' | 'speculative';

export interface StrategySignal {
  score: number;
  band: RiskBand;
  label: string;
  rationale: string[];
  confidence: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

export function tvlTiers(tvlUsd: number): string {
  if (tvlUsd >= 1_000_000_000) return 'mega-liquidity';
  if (tvlUsd >= 100_000_000) return 'deep-liquidity';
  if (tvlUsd >= 20_000_000) return 'established';
  if (tvlUsd >= 5_000_000) return 'emerging';
  return 'early';
}

export function categoryRisk(category: string | null): number {
  const value = (category ?? 'other').toLowerCase();
  if (value.includes('stable')) return 0.35;
  if (value.includes('lend') || value.includes('cdp')) return 0.45;
  if (value.includes('dex') || value.includes('yield')) return 0.55;
  if (value.includes('bridge') || value.includes('staking')) return 0.65;
  if (value.includes('derivative') || value.includes('perpetual')) return 0.75;
  if (value.includes('prediction')) return 0.82;
  return 0.60;
}

export function growthSignal(change7d: number | null): number {
  if (change7d === null) return 0.5;
  if (change7d >= 50) return 1.0;
  if (change7d >= 20) return 0.88;
  if (change7d >= 5) return 0.76;
  if (change7d >= 0) return 0.62;
  if (change7d >= -10) return 0.48;
  if (change7d >= -30) return 0.34;
  return 0.18;
}

export function maturitySignal(ageDays: number | null): number {
  if (ageDays === null) return 0.55;
  if (ageDays >= 1095) return 0.92;
  if (ageDays >= 730) return 0.82;
  if (ageDays >= 365) return 0.72;
  if (ageDays >= 180) return 0.58;
  if (ageDays >= 60) return 0.44;
  return 0.30;
}

export function liquiditySignal(tvlUsd: number): number {
  if (tvlUsd >= 5_000_000_000) return 1.00;
  if (tvlUsd >= 1_000_000_000) return 0.92;
  if (tvlUsd >= 250_000_000) return 0.82;
  if (tvlUsd >= 50_000_000) return 0.70;
  if (tvlUsd >= 10_000_000) return 0.58;
  return 0.45;
}

export function chainDiversity(chains: string[] | null): number {
  if (!chains || chains.length === 0) return 0.45;
  if (chains.length >= 8) return 1.00;
  if (chains.length >= 5) return 0.88;
  if (chains.length >= 3) return 0.76;
  if (chains.length === 2) return 0.64;
  return 0.52;
}

export function buildStrategySignal(context: StrategyContext): StrategySignal {
  const liquidity = liquiditySignal(context.tvlUsd);
  const growth = growthSignal(context.change7d);
  const maturity = maturitySignal(context.ageDays);
  const risk = categoryRisk(context.category);
  const chain = context.chain ? chainDiversity([context.chain]) : 0.52;
  const raw = liquidity * 0.36 + growth * 0.28 + maturity * 0.20 + (1 - risk) * 0.16;
  const score = Math.round(clamp(raw * 100, 1, 99));
  const confidence = Math.round(clamp(
    liquidity * 42 +
      growth * 24 +
      maturity * 20 +
      chain * 14,
    20,
    98,
  ));

  let band: RiskBand;
  let label: string;
  if (score >= 72) {
    band = 'conservative';
    label = 'watch closely';
  } else if (score >= 48) {
    band = 'balanced';
    label = 'qualify before acting';
  } else {
    band = 'speculative';
    label = 'small, experimental position';
  }

  const rationale: string[] = [];
  rationale.push(`Liquidity tier: ${tvlTiers(context.tvlUsd)}.`);
  if (context.change7d === null) {
    rationale.push('Recent growth is unknown, so momentum adds no confidence.');
  } else if (context.change7d >= 5) {
    rationale.push('Positive seven-day momentum improves the launch case.');
  } else if (context.change7d < 0) {
    rationale.push('Negative seven-day momentum requires a smaller starting size.');
  } else {
    rationale.push('Seven-day growth is flat and remains neutral.');
  }
  rationale.push(`Category risk adjustment: ${Math.round(risk * 100)} points.`);
  if (context.ageDays === null) {
    rationale.push('Protocol age is unknown; verify operating history manually.');
  } else if (context.ageDays >= 365) {
    rationale.push('The protocol has a mature operating history.');
  } else {
    rationale.push('The protocol is relatively young and needs closer monitoring.');
  }

  return { score, band, label, rationale, confidence };
}

export function rankStrategySignals(signals: StrategySignal[]): StrategySignal[] {
  return [...signals].sort((left, right) =>
    right.score - left.score ||
    right.confidence - left.confidence ||
    left.band.localeCompare(right.band),
  );
}

export function formatSignalScore(score: number): string {
  return `${clamp(Math.round(score), 0, 100).toString().padStart(2, '0')}/100`;
}

export interface PositionPlan {
  startingUsd: number;
  maxUsd: number;
  holdDays: number;
  reviewDays: number;
  stopLossPct: number;
}

export function positionPlan(signal: StrategySignal, tvlUsd: number): PositionPlan {
  const scale = tvlUsd >= 1_000_000_000 ? 1.0 : tvlUsd >= 100_000_000 ? 0.72 : 0.48;
  if (signal.band === 'conservative') {
    return {
      startingUsd: Math.round(100 * scale),
      maxUsd: Math.round(300 * scale),
      holdDays: 60,
      reviewDays: 7,
      stopLossPct: 20,
    };
  }
  if (signal.band === 'balanced') {
    return {
      startingUsd: Math.round(50 * scale),
      maxUsd: Math.round(150 * scale),
      holdDays: 45,
      reviewDays: 5,
      stopLossPct: 30,
    };
  }
  return {
    startingUsd: Math.round(25 * scale),
    maxUsd: Math.round(75 * scale),
    holdDays: 30,
    reviewDays: 3,
    stopLossPct: 40,
  };
}

export function weeklyCheckList(band: RiskBand): string[] {
  const common = [
    'Verify the protocol homepage and official documentation.',
    'Check whether a governance or token proposal exists.',
    'Record wallet balances before and after the activity.',
  ];
  if (band === 'conservative') {
    return [
      ...common,
      'Maintain the position only while TVL remains stable.',
      'Review official social channels for product milestones.',
    ];
  }
  if (band === 'balanced') {
    return [
      ...common,
      'Pause expansion if weekly TVL falls by more than 15 percent.',
      'Watch incentive emissions and unlock schedules.',
    ];
  }
  return [
    ...common,
    'Use the smallest qualifying position.',
    'Exit immediately if liquidity or contract warnings appear.',
  ];
}

export function validateStrategySignal(signal: StrategySignal): string | null {
  if (!Number.isFinite(signal.score) || signal.score < 0 || signal.score > 100) {
    return 'strategy score must be between 0 and 100';
  }
  if (!Number.isFinite(signal.confidence) || signal.confidence < 0 || signal.confidence > 100) {
    return 'strategy confidence must be between 0 and 100';
  }
  if (!['conservative', 'balanced', 'speculative'].includes(signal.band)) {
    return 'strategy risk band is invalid';
  }
  if (signal.rationale.length < 3) {
    return 'strategy rationale is incomplete';
  }
  return null;
}

export interface SecurityCheck {
  name: string;
  question: string;
  severity: 'low' | 'medium' | 'high';
}

export const SECURITY_CHECKS: SecurityCheck[] = [
  {
    name: 'official-links',
    question: 'Does the protocol page lead only to official, independently verified domains?',
    severity: 'high',
  },
  {
    name: 'contract-verification',
    question: 'Are deployed contracts verified and readable on the relevant explorer?',
    severity: 'high',
  },
  {
    name: 'admin-controls',
    question: 'Can a team key or multisig withdraw, pause, or change major protocol terms?',
    severity: 'high',
  },
  {
    name: 'oracle-dependency',
    question: 'Which oracle feeds price assets and what fallback exists during outages?',
    severity: 'medium',
  },
  {
    name: 'token-schedule',
    question: 'Has the team disclosed incentives, vesting, governance, or token launch terms?',
    severity: 'medium',
  },
  {
    name: 'bridge-exposure',
    question: 'Does the strategy require a bridge or third-party wrapped asset?',
    severity: 'high',
  },
  {
    name: 'liquidity-withdrawal',
    question: 'Can users withdraw in normal conditions and during a market shock?',
    severity: 'high',
  },
];

export interface ScenarioResult {
  name: string;
  tvlMultiple: number;
  growthMultiple: number;
  impliedMultiple: number;
}

export function runSimpleScenarios(tvlUsd: number, growthPct: number | null): ScenarioResult[] {
  const growth = growthPct ?? 0;
  const scenarios: Array<[string, number, number]> = [
    ['downside', 0.75, Math.min(growth, 0) * 0.5],
    ['base', 1.0, growth * 0.5],
    ['upside', 1.35, Math.max(growth, 0) * 0.75],
  ];
  return scenarios.map(([name, tvlMultiple, growthMultiple]) => ({
    name,
    tvlMultiple,
    growthMultiple,
    impliedMultiple: tvlMultiple * (1 + growthMultiple / 100),
  }));
}

export function formatUsdMillions(tvlUsd: number): string {
  if (tvlUsd >= 1_000_000_000) {
    return `$${(tvlUsd / 1_000_000_000).toFixed(2)}B`;
  }
  if (tvlUsd >= 1_000_000) {
    return `$${(tvlUsd / 1_000_000).toFixed(1)}M`;
  }
  if (tvlUsd >= 1_000) {
    return `$${(tvlUsd / 1_000).toFixed(1)}K`;
  }
  return `$${Math.max(0, Math.round(tvlUsd))}`;
}

export function categoryLabel(category: string | null): string {
  const value = (category ?? '').trim();
  return value ? value : 'Uncategorized';
}

export function chainLabel(chain: string | null): string {
  const value = (chain ?? '').trim();
  return value ? value : 'Unknown chain';
}

export interface LaunchChecklistItem {
  id: string;
  title: string;
  description: string;
  severity: 'required' | 'recommended';
}

export const LAUNCH_CHECKLIST: LaunchChecklistItem[] = [
  {
    id: 'read-contract',
    title: 'Read the protocol contract',
    description: 'Confirm that rewards, deposits, upgrades, and withdrawals match the protocol documentation.',
    severity: 'required',
  },
  {
    id: 'verify-team',
    title: 'Verify the team',
    description: 'Check public project accounts, team identities, audits, and published incident history.',
    severity: 'required',
  },
  {
    id: 'check-liquidity',
    title: 'Check exit liquidity',
    description: 'Measure available liquidity for both the deposited and receipt assets.',
    severity: 'required',
  },
  {
    id: 'confirm-chain',
    title: 'Confirm the deployment chain',
    description: 'Use the same mainnet chain shown by the protocol and verify the wallet network.',
    severity: 'required',
  },
  {
    id: 'record-wallet',
    title: 'Record the wallet activity',
    description: 'Save transaction hashes, timestamps, positions, and every claimed reward.',
    severity: 'recommended',
  },
  {
    id: 'set-review',
    title: 'Set a review date',
    description: 'Add calendar reminders for TVL, incentive, governance, and unlock reviews.',
    severity: 'recommended',
  },
];

export function launchChecklistForBand(band: RiskBand): LaunchChecklistItem[] {
  if (band === 'speculative') {
    return LAUNCH_CHECKLIST.filter((item) => item.severity === 'required');
  }
  if (band === 'balanced') {
    return [...LAUNCH_CHECKLIST];
  }
  return [
    ...LAUNCH_CHECKLIST,
    {
      id: 'stability-review',
      title: 'Run a stability review',
      description: 'Compare a trailing stability period before increasing position size.',
      severity: 'recommended',
    },
  ];
}

export function estimateMonthlyGas(chain: string | null, actionsPerMonth: number): number {
  const chainName = (chain ?? '').toLowerCase();
  const base = chainName.includes('ethereum') ? 18 :
    chainName.includes('arbitrum') ? 3 :
      chainName.includes('optimism') || chainName.includes('base') ? 2 :
        chainName.includes('solana') ? 0.12 : 5;
  return Math.round(base * Math.max(1, actionsPerMonth) * 100) / 100;
}

export function shouldIncreasePosition(signal: StrategySignal, tvlChangePct: number): boolean {
  if (signal.band === 'speculative') return false;
  if (signal.confidence < 65) return false;
  if (tvlChangePct < -10) return false;
  if (tvlChangePct > 40) return false;
  return signal.score >= 68;
}

export interface ReviewCadence {
  intervalDays: number;
  checks: string[];
  escalation: string;
}

export function reviewCadenceForBand(band: RiskBand): ReviewCadence {
  if (band === 'conservative') {
    return {
      intervalDays: 7,
      checks: ['TVL', 'weekly growth', 'contract changes', 'governance proposals'],
      escalation: 'Reduce size if two core metrics deteriorate.',
    };
  }
  if (band === 'balanced') {
    return {
      intervalDays: 5,
      checks: ['TVL', 'liquidity', 'rewards', 'withdrawal status'],
      escalation: 'Pause the next action after a single failed safety check.',
    };
  }
  return {
    intervalDays: 3,
    checks: ['contract state', 'site authenticity', 'exit liquidity', 'position size'],
    escalation: 'Exit rather than add capital on an unresolved warning.',
  };
}

export function summarizeBand(band: RiskBand): string {
  if (band === 'conservative') return 'Established protocol with a comparatively stronger launch signal.';
  if (band === 'balanced') return 'Mixed evidence that warrants measured qualification.';
  return 'Weak or incomplete evidence that warrants only an experimental position.';
}

export interface FundingGuardrail {
  maximumPercentOfPortfolio: number;
  maximumPercentPerProtocol: number;
  minimumReviewIntervalDays: number;
}

export function fundingGuardrails(band: RiskBand): FundingGuardrail {
  if (band === 'conservative') {
    return {
      maximumPercentOfPortfolio: 5,
      maximumPercentPerProtocol: 2,
      minimumReviewIntervalDays: 7,
    };
  }
  if (band === 'balanced') {
    return {
      maximumPercentOfPortfolio: 2,
      maximumPercentPerProtocol: 1,
      minimumReviewIntervalDays: 5,
    };
  }
  return {
    maximumPercentOfPortfolio: 1,
    maximumPercentPerProtocol: 0.25,
    minimumReviewIntervalDays: 3,
  };
}

export function protocolNameForDisplay(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 80);
}

export interface ActivityBudget {
  weeklyUsd: number;
  monthlyUsd: number;
  annualUsd: number;
}

export function activityBudget(startingUsd: number, actionsPerMonth: number, gasPerAction: number): ActivityBudget {
  const weeklyUsd = startingUsd * 0.05 + actionsPerMonth * gasPerAction / 4;
  const monthlyUsd = startingUsd * 0.20 + actionsPerMonth * gasPerAction;
  const annualUsd = monthlyUsd * 12;
  return {
    weeklyUsd: Math.round(weeklyUsd * 100) / 100,
    monthlyUsd: Math.round(monthlyUsd * 100) / 100,
    annualUsd: Math.round(annualUsd * 100) / 100,
  };
}

export const ACTIVITY_LEVELS = ['daily', 'weekly', 'monthly', 'one-time'] as const;

export type ActivityLevel = typeof ACTIVITY_LEVELS[number];

export function normalizeActivityLevel(value: string | null): ActivityLevel {
  const valueName = (value ?? '').toLowerCase();
  if (ACTIVITY_LEVELS.includes(valueName as ActivityLevel)) {
    return valueName as ActivityLevel;
  }
  return 'weekly';
}

export function activityReminder(activity: ActivityLevel): string {
  if (activity === 'daily') return 'Review position safety and transaction alerts every day.';
  if (activity === 'weekly') return 'Record activity and review protocol status once each week.';
  if (activity === 'monthly') return 'Review incentives and TVL on a monthly calendar.';
  return 'Use only the first qualifying action and record the final exit.';
}

export interface RiskMatrixRow {
  trigger: string;
  warning: string;
  response: string;
}

export const RISK_MATRIX: RiskMatrixRow[] = [
  {
    trigger: 'TVL decline',
    warning: 'Liquidity leaves the protocol faster than the selected activity grows.',
    response: 'Freeze new positions and review withdrawal behavior.',
  },
  {
    trigger: 'Admin transfer',
    warning: 'A privileged address gains control or changes protocol terms.',
    response: 'Exit if funds remain movable and record the incident.',
  },
  {
    trigger: 'Oracle outage',
    warning: 'Asset prices or collateral ratios stop updating correctly.',
    response: 'Avoid supply and borrow actions until feeds recover.',
  },
  {
    trigger: 'Bridge outage',
    warning: 'A required asset or route cannot be moved reliably.',
    response: 'Do not add cross-chain capital through the unavailable route.',
  },
  {
    trigger: 'Incentive cut',
    warning: 'Program emissions end or become less favorable.',
    response: 'Recalculate expected value and reduce the position.',
  },
];

export interface EscalationRule {
  failedChecks: number;
  action: 'continue' | 'review' | 'pause' | 'exit';
}

export function escalationRule(failedChecks: number): EscalationRule {
  if (failedChecks <= 0) return { failedChecks: 0, action: 'continue' };
  if (failedChecks === 1) return { failedChecks: 1, action: 'review' };
  if (failedChecks === 2) return { failedChecks: 2, action: 'pause' };
  return { failedChecks, action: 'exit' };
}

export function riskMatrixAction(trigger: string): string {
  const row = RISK_MATRIX.find((entry) => entry.trigger.toLowerCase() === trigger.toLowerCase());
  return row ? row.response : 'Pause activity and verify the protocol status.';
}

export function repeatedWarningCount(warnings: string[]): number {
  const unique = new Set(warnings.map((warning) => warning.trim().toLowerCase()).filter(Boolean));
  return unique.size;
}

export function healthLabel(tvlChangePct: number): string {
  if (tvlChangePct >= 10) return 'accelerating';
  if (tvlChangePct >= 0) return 'stable';
  if (tvlChangePct >= -10) return 'softening';
  return 'declining';
}

export function confidenceLabel(confidence: number): string {
  if (confidence >= 85) return 'high';
  if (confidence >= 65) return 'moderate';
  return 'low';
}

export function protocolStatusLabel(hasToken: boolean): string {
  return hasToken ? 'live-token' : 'pre-token';
}

export function validateProtocolStatus(hasToken: boolean): boolean {
  return typeof hasToken === 'boolean';
}
