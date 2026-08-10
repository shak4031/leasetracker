import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateLeasePayment,
  consensusFromPairs,
  decomposeFactory,
  solvePair,
  MILEAGE_ADJ,
} from './leaseMath.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesPath = path.resolve(__dirname, '../../../fixtures/lease-golden-fixtures.json');
const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));

describe('lease math golden fixtures', () => {
  it('matches the reference payment and solver values for the provided fixtures', () => {
    for (const fixture of fixtures) {
      const result = calculateLeasePayment({
        msrp: fixture.msrp,
        sellingPrice: fixture.sellingPrice,
        capitalizedFees: fixture.capitalizedFees,
        rebates: fixture.rebates,
        capReduction: fixture.capReduction,
        residualPct: fixture.residualPct,
        odometerMiles: fixture.odometerMiles,
        moneyFactor: fixture.moneyFactor,
        taxRate: fixture.taxRate,
        termMonths: fixture.termMonths,
      });

      if (fixture.expectedMonthlyWithTax !== 0) {
        expect(result.monthlyWithTax).toBeCloseTo(fixture.expectedMonthlyWithTax, 2);
      }
      expect(result.apr).toBeCloseTo(fixture.expectedApr, 6);
      if (fixture.expectedResidualValue !== 0) {
        expect(result.residualValue).toBeCloseTo(fixture.expectedResidualValue, 2);
      }
    }
  });

  it('recovers the golden solver values within tolerance', () => {
    const cases = fixtures.filter((fixture) => fixture.solverCase);
    for (const fixture of cases) {
      const pairResult = solvePair(
        fixture.msrp,
        fixture.p1,
        fixture.p2,
        fixture.c1,
        fixture.c2,
        fixture.termMonths,
        fixture.termMonths,
      );

      expect(pairResult.reason).toBeUndefined();
      expect(pairResult.moneyFactor).toBeCloseTo(0.00186, 5);
      expect(pairResult.residualPct).toBeCloseTo(0.72, 5);
    }
  });

  it('builds consensus and decomposition correctly', () => {
    const consensus = consensusFromPairs([
      { moneyFactor: 0.00186, residualPct: 0.69 },
      { moneyFactor: 0.00186, residualPct: 0.70 },
      { moneyFactor: 0.00186, residualPct: 0.71 },
      { moneyFactor: 0.00186, residualPct: 0.72 },
      { moneyFactor: 0.00186, residualPct: 0.73 },
      { moneyFactor: 0.00186, residualPct: 0.74 },
      { moneyFactor: 0.00186, residualPct: 0.75 },
      { moneyFactor: 0.00186, residualPct: 0.76 },
    ]);

    expect(consensus.confidence).toBe('HIGH');
    expect(consensus.pairCount).toBe(8);

    const decomposition = decomposeFactory(
      61790,
      0.72,
      0.68,
      0.00186,
      0.00437,
      24,
      1500,
      50000,
      44000,
    );

    expect(decomposition.rateSupport).toBeLessThan(0);
  });
});
