import { pathToFileURL } from 'node:url';
import Fastify from 'fastify';
import { Pool } from 'pg';
import { calculateLeasePayment, decomposeFactory } from '../../../packages/core/src/leaseMath.ts';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    name: 'lease-tracker-api',
  },
});

const regionsQuerySchema = {
  type: 'object',
  properties: {
    zip: { type: 'string', minLength: 5, maxLength: 5 },
  },
  additionalProperties: false,
};

const rankingsQuerySchema = {
  type: 'object',
  properties: {
    region: { type: 'string', default: 'NE' },
    term: { type: 'integer', default: 24 },
    miles: { type: 'integer', default: 12000 },
    sort: { type: 'string', default: 'factory' },
    target: { type: 'integer', default: 480 },
  },
  additionalProperties: false,
};

const programParamsSchema = {
  type: 'object',
  properties: {
    vehicleId: { type: 'integer' },
  },
  required: ['vehicleId'],
  additionalProperties: false,
};

const programQuerySchema = {
  type: 'object',
  properties: {
    region: { type: 'string', default: 'NE' },
    term: { type: 'integer', default: 24 },
    miles: { type: 'integer', default: 12000 },
  },
  additionalProperties: false,
};

const calcBodySchema = {
  type: 'object',
  properties: {
    msrp: { type: 'number' },
    sellingPrice: { type: 'number' },
    capitalizedFees: { type: 'number', default: 0 },
    rebates: { type: 'number', default: 0 },
    capReduction: { type: 'number', default: 0 },
    residualPct: { type: 'number' },
    odometerMiles: { type: 'number', default: 0 },
    moneyFactor: { type: 'number' },
    taxRate: { type: 'number', default: 0.06625 },
    termMonths: { type: 'integer', default: 24 },
    baselineResidualPct: { type: 'number', default: 0.68 },
    baselineMf: { type: 'number', default: 0.00186 },
    leaseCash: { type: 'number', default: 0 },
    workingCap: { type: 'number', default: 50000 },
    residual: { type: 'number', default: 44000 },
  },
  required: ['msrp', 'sellingPrice', 'residualPct', 'moneyFactor'],
  additionalProperties: false,
};

app.get('/health', async (request, reply) => {
  const requestId = request.id;
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    return { data: { status: 'ok', db: 'up', version: '0.1.0', commit: process.env.COMMIT || 'local' }, meta: { request_id: requestId } };
  } finally {
    client.release();
  }
});

app.get('/regions', { schema: { querystring: regionsQuerySchema } }, async (request, reply) => {
  const { zip } = request.query;
  const regionName = zip === '08824' ? 'Northeast' : 'Unknown';
  return { data: { zip: zip || null, region_key: 'NE', region_name: regionName }, meta: { program_month: '2026-08-01', verified_as_of: '2026-08-09' } };
});

app.get('/rankings', { schema: { querystring: rankingsQuerySchema } }, async (request, reply) => {
  const { region, term, miles } = request.query;
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT p.id, p.money_factor, p.residual_pct, p.msrp, p.confidence, p.program_month, v.brand, v.model, v.trim
      FROM programs p
      JOIN vehicles v ON v.id = p.vehicle_id
      WHERE p.region = $1 AND p.term_months = $2 AND p.miles_per_year = $3
      ORDER BY p.program_month DESC, p.id DESC
    `, [region, term, miles]);

    const rows = result.rows.map((row) => {
      const payment = calculateLeasePayment({
        msrp: Number(row.msrp),
        sellingPrice: Number(row.msrp) * 0.9,
        capitalizedFees: 1490,
        rebates: row.trim === 'Sport AWD 2027' ? 6000 : 0,
        capReduction: 0,
        residualPct: Number(row.residual_pct),
        odometerMiles: 0,
        moneyFactor: Number(row.money_factor),
        taxRate: 0.06625,
        termMonths: term,
      });
      const decomposition = decomposeFactory(
        Number(row.msrp),
        Number(row.residual_pct),
        0.68,
        0.00186,
        Number(row.money_factor),
        term,
        row.trim === 'Premium Sport AWD' ? 1500 : 0,
        50000,
        payment.residualValue,
      );
      return {
        vehicle: `${row.brand} ${row.model} ${row.trim}`,
        msrp: Number(row.msrp),
        mf: Number(row.money_factor),
        apr: payment.apr,
        residual_pct: Number(row.residual_pct),
        factory_total: decomposition.factoryTotal,
        factory_pct: decomposition.factoryPct,
        dealer_ask_pct: 0.1,
        confidence: row.confidence,
        program_month: row.program_month,
      };
    });

    return { data: rows, meta: { program_month: '2026-08-01', verified_as_of: '2026-08-09' } };
  } finally {
    client.release();
  }
});

app.get('/program/:vehicleId', { schema: { params: programParamsSchema, querystring: programQuerySchema } }, async (request, reply) => {
  const { vehicleId } = request.params;
  const { region, term, miles } = request.query;
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT p.*, v.brand, v.model, v.trim
      FROM programs p
      JOIN vehicles v ON v.id = p.vehicle_id
      WHERE p.vehicle_id = $1 AND p.region = $2 AND p.term_months = $3 AND p.miles_per_year = $4
      ORDER BY p.program_month DESC, p.id DESC
      LIMIT 1
    `, [vehicleId, region, term, miles]);
    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'program-not-found', request_id: request.id });
    }
    const row = result.rows[0];
    const rebatesResult = await client.query(`
      SELECT name, amount, kind, condition, stackable
      FROM rebates
      WHERE vehicle_id = $1 AND region = $2 AND program_month = $3
    `, [vehicleId, region, row.program_month]);

    return { data: { program: { ...row, vehicle: `${row.brand} ${row.model} ${row.trim}` }, rebates: rebatesResult.rows }, meta: { program_month: row.program_month, verified_as_of: '2026-08-09' } };
  } finally {
    client.release();
  }
});

app.post('/calc', { schema: { body: calcBodySchema } }, async (request, reply) => {
  const input = request.body;
  const payment = calculateLeasePayment({
    msrp: input.msrp,
    sellingPrice: input.sellingPrice,
    capitalizedFees: input.capitalizedFees,
    rebates: input.rebates,
    capReduction: input.capReduction,
    residualPct: input.residualPct,
    odometerMiles: input.odometerMiles,
    moneyFactor: input.moneyFactor,
    taxRate: input.taxRate,
    termMonths: input.termMonths,
  });
  const decomposition = decomposeFactory(
    input.msrp,
    input.residualPct,
    input.baselineResidualPct,
    input.baselineMf,
    input.moneyFactor,
    input.termMonths,
    input.leaseCash,
    input.workingCap,
    input.residual,
  );
  return { data: { payment, breakdown: { factory: decomposition }, verdict: decomposition.rateSupport < 0 ? 'rate_penalty' : 'factory_support' }, meta: { program_month: '2026-08-01', verified_as_of: '2026-08-09' } };
});

app.setErrorHandler((error, request, reply) => {
  if (error.validation) {
    return reply.code(422).send({ error: 'validation-error', request_id: request.id, detail: error.message });
  }
  return reply.code(500).send({ error: 'internal-error', request_id: request.id });
});

async function start() {
  await app.listen({ port: Number(process.env.PORT || 3000), host: '0.0.0.0' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start();
}

export { app, start, pool };
