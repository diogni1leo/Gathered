# Gathered Supabase migration

Payload remains the active source until the Supabase copy is independently verified.

## Apply the additive schema

1. Open the connected Supabase project.
2. Go to **SQL Editor** and create a new query.
3. Paste the complete contents of
   `supabase/migrations/202611270001_gathered.sql`.
4. Run the query once.

The migration is additive and idempotent. It creates the relational Gathered
schema, indexes, authentication profile trigger, row-level security policies,
and the current six denominations, six churches, and eight service-time rows.
Existing rows with the same IDs are preserved.

## Verify before cutover

Run this query in SQL Editor:

```sql
select
  (select count(*) from public.denominations) as denominations,
  (select count(*) from public.churches) as churches,
  (select count(*) from public.church_services) as church_services;
```

Expected minimum counts:

- denominations: 6
- churches: 6
- church_services: 8

The application can then switch `/` from Payload to `getSupabaseChurches()` in
`src/lib/supabase-directory.ts`. Keep Payload unchanged until that read is
verified in preview and a managed production build.

## Security note

The schema enables RLS. Public access is limited to approved churches,
denominations, their service times, and explicitly public community posts.
Private account, membership, subscription, and media metadata requires a
Supabase Auth session. Service-role credentials must never be exposed to the
browser.
