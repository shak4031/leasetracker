export const MILEAGE_ADJ = 0.25;
export const MIN_CAP_SPREAD = 2500;

export interface LeaseInputs {
  msrp: number;
  sellingPrice: number;
  capitalizedFees: number;
  rebates: number;
  capReduction: number;
  residualPct: number;
  odometerMiles: number;
  moneyFactor: number;
  taxRate: number;
  termMonths: number;
}

export interface LeasePaymentResult {
  residualValue: number;
  netCapCost: number;
  depreciation: number;
  rentCharge: number;
  monthlyBase: number;
  monthlyWithTax: number;
  apr: number;
}

export interface SolvePairResult {
  moneyFactor: number;
  residualPct: number;
  reason?: string;
}

export interface ConsensusResult {
  moneyFactor: number;
  residualPct: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  pairCount: number;
}

export interface FactoryDecompositionResult {
  residualSupport: number;
  rateSupport: number;
  factoryTotal: number;
  factoryPct: number;
}

export function calculateLeasePayment(input: LeaseInputs): LeasePaymentResult {
  const residualValue = Math.max(0, input.msrp * input.residualPct - input.odometerMiles * MILEAGE_ADJ);
  const netCapCost = input.sellingPrice + input.capitalizedFees - input.rebates - input.capReduction;
  const depreciation = (netCapCost - residualValue) / input.termMonths;
  const rentCharge = (netCapCost + residualValue) * input.moneyFactor;
  const monthlyBase = depreciation + rentCharge;
  const monthlyWithTax = monthlyBase * (1 + input.taxRate);

  return {
    residualValue,
    netCapCost,
    depreciation,
    rentCharge,
    monthlyBase,
    monthlyWithTax,
    apr: input.moneyFactor * 2400,
  };
}

export function solvePair(
  msrp: number,
  p1: number,
  p2: number,
  c1: number,
  c2: number,
  termMonths: number,
  t: number,
): SolvePairResult {
  const capSpread = Math.abs(c1 - c2);
  if (capSpread < MIN_CAP_SPREAD) {
    return { moneyFactor: NaN, residualPct: NaN, reason: 'cap_spread' };
  }

  const denom = c1 - c2;
  const term = t ?? termMonths;
  const mf = (p1 - p2) / denom - 1 / term;
  const residual = (p1 - c1 / term - c1 * mf) / (mf - 1 / term);
  const residualPct = residual / msrp;

  if (!(0 < mf && mf < 0.01) || !(0.35 < residualPct && residualPct < 0.95)) {
    return { moneyFactor: NaN, residualPct: NaN, reason: 'plausibility' };
  }

  return { moneyFactor: mf, residualPct };
}

export function consensusFromPairs(pairs: Array<{ moneyFactor: number; residualPct: number }>): ConsensusResult {
  const valid = pairs.filter((pair) => Number.isFinite(pair.moneyFactor) && Number.isFinite(pair.residualPct));
  if (valid.length === 0) {
    return { moneyFactor: NaN, residualPct: NaN, confidence: 'LOW', pairCount: 0 };
  }

  const mfValues = valid.map((pair) => pair.moneyFactor).sort((a, b) => a - b);
  const rvValues = valid.map((pair) => pair.residualPct).sort((a, b) => a - b);
  const mfMedian = median(mfValues);
  const rvMedian = median(rvValues);
  const iqr = iqrValue(mfValues);

  let confidence: ConsensusResult['confidence'] = 'LOW';
  if (iqr < 0.0002) confidence = 'HIGH';
  else if (iqr < 0.0006) confidence = 'MEDIUM';

  const pairCount = valid.length;
  if (pairCount < 8) {
    confidence = 'LOW';
  }

  return { moneyFactor: mfMedian, residualPct: rvMedian, confidence, pairCount };
}

export function decomposeFactory(
  msrp: number,
  programResidualPct: number,
  baselineResidualPct: number,
  baselineMf: number,
  programMf: number,
  termMonths: number,
  leaseCash: number,
  workingCap: number,
  residual: number,
): FactoryDecompositionResult {
  const baselineResidualPctForTerm = baselineResidualPct - 0.055 * ((termMonths - 24) / 12);
  const residualSupport = msrp * (programResidualPct - baselineResidualPctForTerm);
  const rateSupport = (baselineMf - programMf) * (workingCap + residual) * termMonths;
  const factoryTotal = leaseCash + residualSupport + rateSupport;
  const factoryPct = factoryTotal / msrp;

  return {
    residualSupport,
    rateSupport,
    factoryTotal,
    factoryPct,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const middle = Math.floor(values.length / 2);
  if (values.length % 2 === 0) {
    return (values[middle - 1] + values[middle]) / 2;
  }
  return values[middle];
}

function iqrValue(values: number[]): number {
  if (values.length < 2) return 0;
  const q1 = percentile(values, 25);
  const q3 = percentile(values, 75);
  return q3 - q1;
}

function percentile(values: number[], pct: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * (pct / 100);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}
