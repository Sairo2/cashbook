
-- Purchase reminders never create or modify ledger entries.
CREATE TABLE IF NOT EXISTS public.purchases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ledger_id uuid NOT NULL REFERENCES public.ledgers(id) ON DELETE CASCADE,
    details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object')
);
CREATE INDEX IF NOT EXISTS purchases_ledger ON public.purchases (ledger_id);
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchases FROM anon, authenticated;
