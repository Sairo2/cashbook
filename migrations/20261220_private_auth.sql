-- Better Auth uses a server-side PostgreSQL connection, never the Supabase client.
REVOKE ALL PRIVILEGES ON TABLE public."account", public."session", public."user", public."verification"
    FROM anon, authenticated, PUBLIC;
