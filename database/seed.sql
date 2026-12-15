insert into public.price_benchmarks (id, category, unit, rate_per_unit, source_name, last_updated_at)
values
  ('pb-it-telecom', 'IT_TELECOM', 'per_kg', 205.00, 'CPCB Benchmark Index Q4', now() - interval '2 days'),
  ('pb-small-equip', 'SMALL_EQUIPMENT', 'per_kg', 112.00, 'CPCB Benchmark Index Q4', now() - interval '3 days'),
  ('pb-consumer-app', 'CONSUMER_APPLIANCES', 'per_kg', 78.00, 'MPCB Regional Circular Desk', now() - interval '12 days'),
  ('pb-medical-lab', 'MEDICAL_LAB', 'per_unit', 3850.00, 'MH MedTech Recovery Index', now() - interval '1 day')
on conflict (id) do update set
  rate_per_unit = excluded.rate_per_unit,
  source_name = excluded.source_name,
  last_updated_at = excluded.last_updated_at;
