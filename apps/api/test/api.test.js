import test from 'node:test';
import assert from 'node:assert/strict';
import { app, pool } from '../src/server.js';

const baseUrl = 'http://127.0.0.1:3001';

test('health endpoint', async () => {
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.data.status, 'ok');
});

test('calc endpoint', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/calc',
    payload: {
      msrp: 61790,
      sellingPrice: 51755,
      capitalizedFees: 1490,
      rebates: 6000,
      capReduction: 0,
      residualPct: 0.72,
      odometerMiles: 0,
      moneyFactor: 0.00186,
      taxRate: 0.06625,
      termMonths: 24,
    },
  });
  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.ok(body.data.payment.monthlyWithTax > 0);
});
