-- Run this in Supabase SQL Editor to persist OC, UHP Pump, and DCP System fields on the cloud database.

ALTER TABLE public.trucks
  ADD COLUMN IF NOT EXISTS oc_no TEXT,
  ADD COLUMN IF NOT EXISTS oc_date DATE,
  ADD COLUMN IF NOT EXISTS uhp_pump_make TEXT,
  ADD COLUMN IF NOT EXISTS uhp_pump_lpm TEXT,
  ADD COLUMN IF NOT EXISTS uhp_pump_sr_no TEXT,
  ADD COLUMN IF NOT EXISTS dcp_capacity TEXT,
  ADD COLUMN IF NOT EXISTS dcp_hpt_due_date DATE,
  ADD COLUMN IF NOT EXISTS dcp_sr_no TEXT;

ALTER TABLE public.delivery_submissions
  ADD COLUMN IF NOT EXISTS oc_no TEXT,
  ADD COLUMN IF NOT EXISTS oc_date DATE,
  ADD COLUMN IF NOT EXISTS uhp_pump_make TEXT,
  ADD COLUMN IF NOT EXISTS uhp_pump_lpm TEXT,
  ADD COLUMN IF NOT EXISTS uhp_pump_sr_no TEXT,
  ADD COLUMN IF NOT EXISTS dcp_capacity TEXT,
  ADD COLUMN IF NOT EXISTS dcp_hpt_due_date DATE,
  ADD COLUMN IF NOT EXISTS dcp_sr_no TEXT;

-- Refresh PostgREST schema cache so Supabase API immediately recognizes the new columns
NOTIFY pgrst, 'reload schema';
