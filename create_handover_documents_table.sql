-- Run this in Supabase SQL Editor to enable cloud sync for Master Handover Documents

CREATE TABLE IF NOT EXISTS public.handover_documents (
    id TEXT PRIMARY KEY DEFAULT ('DOC-' || UPPER(SUBSTRING(gen_random_uuid()::TEXT, 1, 6))),
    name TEXT NOT NULL,
    mandatory BOOLEAN DEFAULT FALSE,
    active BOOLEAN DEFAULT TRUE,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::TEXT, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::TEXT, NOW()) NOT NULL
);

ALTER TABLE public.handover_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on handover_documents" ON public.handover_documents;
CREATE POLICY "Allow public all on handover_documents" ON public.handover_documents FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'handover_documents'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.handover_documents;
    END IF;
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;

NOTIFY pgrst, 'reload schema';
