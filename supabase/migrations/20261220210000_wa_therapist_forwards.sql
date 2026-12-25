-- Terapis minta pesan diteruskan ke pasien (mis. link video + daftar latihan, lalu
-- "Tolong forward ke wa mamahnya <nama pasien>"). HANYA klinik dengan therapist_relay_enabled.
-- Satu baris per pesan permintaan (request_message_id unik) = pengaman supaya tidak terkirim dua kali.
-- Tabel hanya diakses service role (RLS aktif tanpa policy).

create table if not exists public.wa_therapist_forwards (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  request_message_id uuid not null unique,     -- wa_inbox_messages.id pesan "tolong forward ke ..."
  therapist_conversation_id uuid,
  therapist_id uuid,
  therapist_name text,
  name_hint text,                              -- nama pasien yang ditulis terapis
  patient_id uuid,
  patient_name text,
  patient_conversation_id uuid,
  message_ids uuid[] not null default '{}',    -- pesan terapis yang diteruskan
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'partial', 'planned', 'ambiguous', 'not_found', 'no_content', 'window_closed', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wa_therapist_forwards_clinic_idx on public.wa_therapist_forwards (clinic_id, created_at desc);

alter table public.wa_therapist_forwards enable row level security;
comment on table public.wa_therapist_forwards is
  'Permintaan terapis agar pesannya diteruskan klinik ke WA pasien, beserta hasilnya. Hanya service role.';
