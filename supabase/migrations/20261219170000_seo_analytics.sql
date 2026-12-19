-- Dasbor SEO owner: data Google Search Console dan Google Analytics 4 untuk kaffahphysio.id.
--
-- * seo_daily_metrics: satu baris per klinik per tanggal (GSC klik/tayang/CTR/posisi; GA4 sesi/pengguna/tayang).
-- * seo_query_snapshots: kata kunci teratas per tanggal sinkron (28 hari terakhir), untuk tabel dasbor.
-- * Ditulis hanya oleh service role (fungsi seo-analytics-sync). Dibaca owner/super_admin klinik itu.
-- * Tidak ada data pasien di sini; kata kunci pencarian berasal dari Google.
--
-- Cron harian 06.30 WITA (22.30 UTC) memanggil seo-analytics-sync dengan header x-internal-secret dari Vault.

create table if not exists public.seo_daily_metrics (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  metric_date date not null,
  gsc_clicks integer,
  gsc_impressions integer,
  gsc_ctr numeric,
  gsc_position numeric,
  ga_sessions integer,
  ga_active_users integer,
  ga_pageviews integer,
  synced_at timestamptz not null default now(),
  primary key (clinic_id, metric_date)
);

create table if not exists public.seo_query_snapshots (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  snapshot_date date not null,
  query text not null,
  clicks integer not null default 0,
  impressions integer not null default 0,
  ctr numeric not null default 0,
  position numeric not null default 0,
  primary key (clinic_id, snapshot_date, query)
);

alter table public.seo_daily_metrics enable row level security;
alter table public.seo_query_snapshots enable row level security;
revoke all on public.seo_daily_metrics from anon, authenticated;
revoke all on public.seo_query_snapshots from anon, authenticated;

-- Owner/super_admin hanya melihat klinik miliknya (super_admin semua klinik).
create policy seo_daily_metrics_owner_read on public.seo_daily_metrics
  for select to authenticated
  using (exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role in ('owner', 'super_admin')
      and (u.role = 'super_admin' or u.clinic_id = seo_daily_metrics.clinic_id)
  ));

create policy seo_query_snapshots_owner_read on public.seo_query_snapshots
  for select to authenticated
  using (exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role in ('owner', 'super_admin')
      and (u.role = 'super_admin' or u.clinic_id = seo_query_snapshots.clinic_id)
  ));

grant select on public.seo_daily_metrics to authenticated;
grant select on public.seo_query_snapshots to authenticated;

select cron.unschedule('seo-analytics-sync')
where exists (select 1 from cron.job where jobname = 'seo-analytics-sync');
select cron.schedule('seo-analytics-sync', '30 22 * * *', $cron$
  select net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/seo-analytics-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$cron$);

comment on table public.seo_daily_metrics is 'Metrik harian Search Console + GA4 per klinik. Ditulis service role.';
comment on table public.seo_query_snapshots is 'Kata kunci teratas Search Console per tanggal sinkron. Ditulis service role.';
