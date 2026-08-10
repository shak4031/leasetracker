CREATE TABLE IF NOT EXISTS vehicles (
  id BIGSERIAL PRIMARY KEY,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  trim TEXT NOT NULL,
  model_year INT NOT NULL,
  segment TEXT NOT NULL,
  powertrain TEXT NOT NULL,
  body_style TEXT,
  UNIQUE (brand, model, trim, model_year)
);

CREATE TABLE IF NOT EXISTS programs (
  id BIGSERIAL PRIMARY KEY,
  vehicle_id BIGINT REFERENCES vehicles(id),
  region TEXT NOT NULL,
  program_month DATE NOT NULL,
  term_months INT NOT NULL,
  miles_per_year INT NOT NULL,
  money_factor NUMERIC(7,5) NOT NULL,
  residual_pct NUMERIC(5,4) NOT NULL,
  msrp NUMERIC(10,2) NOT NULL,
  confidence TEXT NOT NULL,
  source TEXT NOT NULL,
  pair_count INT,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_programs_vehicle_region_term_miles
  ON programs (vehicle_id, region, program_month, term_months, miles_per_year);

CREATE TABLE IF NOT EXISTS rebates (
  id BIGSERIAL PRIMARY KEY,
  vehicle_id BIGINT REFERENCES vehicles(id),
  region TEXT NOT NULL,
  program_month DATE NOT NULL,
  name TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  kind TEXT NOT NULL,
  condition TEXT,
  stackable BOOLEAN NOT NULL DEFAULT true,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deals (
  id BIGSERIAL PRIMARY KEY,
  vehicle_id BIGINT REFERENCES vehicles(id),
  region TEXT,
  vin TEXT,
  doc_type TEXT NOT NULL,
  evidence_tier INT NOT NULL,
  msrp NUMERIC(10,2),
  selling_price NUMERIC(10,2),
  money_factor NUMERIC(7,5),
  residual_pct NUMERIC(5,4),
  rebate_total NUMERIC(10,2),
  program_month DATE,
  raw_extract JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deals_vin ON deals (vin);

CREATE OR REPLACE VIEW v_current_programs AS
SELECT DISTINCT ON (vehicle_id, region, term_months, miles_per_year)
  id,
  vehicle_id,
  region,
  program_month,
  term_months,
  miles_per_year,
  money_factor,
  residual_pct,
  msrp,
  confidence,
  source,
  pair_count,
  captured_at
FROM programs
ORDER BY vehicle_id, region, term_months, miles_per_year, program_month DESC, captured_at DESC;

CREATE OR REPLACE VIEW v_subsidy_trend AS
SELECT v.brand, v.powertrain, p.program_month,
       AVG(p.residual_pct) AS avg_rv, AVG(p.money_factor) AS avg_mf
FROM programs p
JOIN vehicles v ON v.id = p.vehicle_id
GROUP BY v.brand, v.powertrain, p.program_month;
