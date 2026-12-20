
-- Access exclusively through authenticated Cashbook routes.
CREATE TABLE IF NOT EXISTS public.purchase_invoices (
    id uuid PRIMARY KEY,
    purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    mime text NOT NULL CHECK (mime IN ('application/pdf','image/jpeg','image/png')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 4000000),
    created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.purchase_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.purchase_invoices FROM anon, authenticated, PUBLIC;
CREATE INDEX IF NOT EXISTS purchase_invoice_owner ON public.purchase_invoices(purchase_id);
