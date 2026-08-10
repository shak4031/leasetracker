-- seed vehicle catalog and verified programs from section 1.5
INSERT INTO vehicles (brand, model, trim, model_year, segment, powertrain, body_style)
VALUES
  ('Cadillac','Optiq','Premium Sport AWD',2026,'ev_luxury','bev','SUV'),
  ('Cadillac','Optiq','Sport AWD 2027',2027,'ev_luxury','bev','SUV'),
  ('Hyundai','Ioniq 9','Limited AWD',2026,'ev_luxury','bev','SUV'),
  ('Kia','EV9','GT-Line AWD',2026,'ev_luxury','bev','SUV'),
  ('Kia','EV9','Wind AWD',2026,'ev_luxury','bev','SUV'),
  ('Chevrolet','Blazer EV','SS AWD',2026,'ev_mainstream','bev','SUV')
ON CONFLICT (brand, model, trim, model_year) DO NOTHING;

WITH vehicle_map AS (
  SELECT id, brand, model, trim, model_year FROM vehicles
)
INSERT INTO programs (vehicle_id, region, program_month, term_months, miles_per_year, money_factor, residual_pct, msrp, confidence, source, pair_count)
SELECT
  vm.id,
  'NE' AS region,
  DATE '2026-08-01' AS program_month,
  24 AS term_months,
  12000 AS miles_per_year,
  CASE
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Premium Sport AWD' THEN 0.00186::numeric
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Sport AWD 2027' THEN 0.00186::numeric
    WHEN vm.brand='Hyundai' AND vm.model='Ioniq 9' AND vm.trim='Limited AWD' THEN 0.00224::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='GT-Line AWD' THEN 0.00204::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='Wind AWD' THEN 0.00204::numeric
    WHEN vm.brand='Chevrolet' AND vm.model='Blazer EV' AND vm.trim='SS AWD' THEN 0.00437::numeric
  END AS money_factor,
  CASE
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Premium Sport AWD' THEN 0.69::numeric
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Sport AWD 2027' THEN 0.72::numeric
    WHEN vm.brand='Hyundai' AND vm.model='Ioniq 9' AND vm.trim='Limited AWD' THEN 0.68::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='GT-Line AWD' THEN 0.62::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='Wind AWD' THEN 0.61::numeric
    WHEN vm.brand='Chevrolet' AND vm.model='Blazer EV' AND vm.trim='SS AWD' THEN 0.71::numeric
  END AS residual_pct,
  CASE
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Premium Sport AWD' THEN 61790.00::numeric
    WHEN vm.brand='Cadillac' AND vm.model='Optiq' AND vm.trim='Sport AWD 2027' THEN 57506.00::numeric
    WHEN vm.brand='Hyundai' AND vm.model='Ioniq 9' AND vm.trim='Limited AWD' THEN 73460.00::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='GT-Line AWD' THEN 77190.00::numeric
    WHEN vm.brand='Kia' AND vm.model='EV9' AND vm.trim='Wind AWD' THEN 65850.00::numeric
    WHEN vm.brand='Chevrolet' AND vm.model='Blazer EV' AND vm.trim='SS AWD' THEN 61600.00::numeric
  END AS msrp,
  'HIGH'::text AS confidence,
  'manual'::text AS source,
  8 AS pair_count
FROM vehicle_map vm
WHERE (vm.brand, vm.model, vm.trim, vm.model_year) IN (
  ('Cadillac','Optiq','Premium Sport AWD',2026),
  ('Cadillac','Optiq','Sport AWD 2027',2027),
  ('Hyundai','Ioniq 9','Limited AWD',2026),
  ('Kia','EV9','GT-Line AWD',2026),
  ('Kia','EV9','Wind AWD',2026),
  ('Chevrolet','Blazer EV','SS AWD',2026)
);

INSERT INTO rebates (vehicle_id, region, program_month, name, amount, kind, condition, stackable)
SELECT id, 'NE', DATE '2026-08-01', 'Lease Cash', CASE
  WHEN brand='Cadillac' AND model='Optiq' AND trim='Premium Sport AWD' THEN 1500.00
  WHEN brand='Cadillac' AND model='Optiq' AND trim='Sport AWD 2027' THEN 6000.00
  WHEN brand='Hyundai' AND model='Ioniq 9' AND trim='Limited AWD' THEN 12000.00
  WHEN brand='Kia' AND model='EV9' AND trim='GT-Line AWD' THEN 15300.00
  WHEN brand='Kia' AND model='EV9' AND trim='Wind AWD' THEN 15100.00
  ELSE 0.00
END, 'universal', NULL, true
FROM vehicles
WHERE (brand, model, trim, model_year) IN (
  ('Cadillac','Optiq','Premium Sport AWD',2026),
  ('Cadillac','Optiq','Sport AWD 2027',2027),
  ('Hyundai','Ioniq 9','Limited AWD',2026),
  ('Kia','EV9','GT-Line AWD',2026),
  ('Kia','EV9','Wind AWD',2026)
);
