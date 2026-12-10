-- Run this in Supabase SQL Editor to enable real-time cloud sync for Apparatus Demonstration & Handover Records

CREATE TABLE IF NOT EXISTS public.demonstration_records (
    id TEXT PRIMARY KEY,
    truck_id TEXT NOT NULL UNIQUE,
    customer_id TEXT,
    record_no TEXT,
    status TEXT DEFAULT 'Draft',
    current_day INTEGER DEFAULT 1,
    training_days INTEGER DEFAULT 1,
    start_date TEXT,
    commissioning_date TEXT,
    station_location TEXT,
    engineer_name TEXT,
    receiving_officer TEXT,
    remarks TEXT,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::TEXT, NOW()) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::TEXT, NOW()) NOT NULL
);

ALTER TABLE public.demonstration_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on demonstration_records" ON public.demonstration_records;
CREATE POLICY "Allow public all on demonstration_records" ON public.demonstration_records FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'demonstration_records'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.demonstration_records;
    END IF;
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
