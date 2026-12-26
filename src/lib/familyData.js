// Data menu "Keluarga Pasien" (Clinic Management). Semua akses lewat RLS staf
// (owner/admin klinik sendiri). Fungsi RPC dari migrasi
// 20261216100000_family_kinds_suggestions.sql; selama migrasi itu belum
// dipasang, halaman tetap bisa dibuka dengan data dasar (schemaReady = false).

import { supabase } from '@/lib/customSupabaseClient';
import { searchPatientsWith } from '@/lib/patientSearch';
import { familyOf, toStored } from '@/lib/familyRelations';

const PATIENT_COLS = 'id, full_name, nickname, gender, birth_date, status, medical_record_number';

const groupSelect = (withKind) => `
  id, name, notes, created_at${withKind ? ', kind' : ''},
  family_members ( id, patient_id, patients ( ${PATIENT_COLS} ) ),
  family_relations ( id, from_member_id, to_member_id, relation )
`;

const isMissingSchema = (error) => Boolean(error) && (
  ['42703', '42883', 'PGRST202', '42P01', 'PGRST205'].includes(error.code)
  || /does not exist|could not find/i.test(error.message || '')
);

export async function fetchFamilyData(clinicId) {
  let schemaReady = true;
  let res = await supabase.from('family_groups').select(groupSelect(true))
    .eq('clinic_id', clinicId).order('created_at', { ascending: true });
  if (res.error && isMissingSchema(res.error)) {
    schemaReady = false;
    res = await supabase.from('family_groups').select(groupSelect(false))
      .eq('clinic_id', clinicId).order('created_at', { ascending: true });
  }
  if (res.error) throw res.error;

  let stats = {};
  const st = await supabase.rpc('family_member_stats', { p_clinic_id: clinicId });
  if (st.error) {
    if (!isMissingSchema(st.error)) throw st.error;
    schemaReady = false;
  } else {
    for (const s of st.data || []) stats[s.patient_id] = s;
  }

  const groups = (res.data || []).map((g) => ({
    ...g,
    kind: g.kind || 'keluarga',
    members: (g.family_members || []).filter((m) => m.patients),
    relations: g.family_relations || [],
  }));
  return { groups, stats, schemaReady };
}

// Keluarga satu pasien untuk detail pasien. Grup teman dan kolega tidak ikut;
// semuanya tetap ada di Kelola Keluarga.
export async function fetchFamilyOf(patientId) {
  const mine = await supabase.from('family_members').select('group_id').eq('patient_id', patientId);
  if (mine.error) throw mine.error;
  const ids = [...new Set((mine.data || []).map((m) => m.group_id))];
  if (!ids.length) return [];
  const { data, error } = await supabase.from('family_groups').select(groupSelect(true))
    .in('id', ids).eq('kind', 'keluarga').order('created_at', { ascending: true });
  if (error) throw error;
  return familyOf(data, patientId);
}

export async function fetchSuggestions(clinicId) {
  const { data, error } = await supabase.rpc('family_suggestions', { p_clinic_id: clinicId });
  if (error) {
    if (isMissingSchema(error)) return null;
    throw error;
  }
  return data || [];
}

export async function fetchAutoRules(clinicId) {
  const { data, error } = await supabase.from('family_auto_rules')
    .select('referral_as_friend, same_phone, phone_owner, updated_at')
    .eq('clinic_id', clinicId).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return null;
    throw error;
  }
  return data || { referral_as_friend: false, same_phone: false, phone_owner: false };
}

export async function saveAutoRules(clinicId, rules) {
  const { error } = await supabase.from('family_auto_rules').upsert({
    clinic_id: clinicId,
    referral_as_friend: Boolean(rules.referral_as_friend),
    same_phone: Boolean(rules.same_phone),
    phone_owner: Boolean(rules.phone_owner),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function dismissSuggestion(clinicId, s) {
  const { error } = await supabase.from('family_suggestion_dismissals').insert({
    clinic_id: clinicId, source: s.source, patient_id: s.patient_id, other_patient_id: s.other_patient_id,
  });
  if (error && error.code !== '23505') throw error;
}

// "a adalah rel dari b". groupId kosong = cari grup berjenis kind yang berisi b, atau buat baru.
export async function linkPatients(clinicId, { a, rel, b, groupId = null, newGroupName = null, kind = 'keluarga' }) {
  const { data, error } = await supabase.rpc('family_link_patients', {
    p_clinic_id: clinicId, p_a: a, p_rel: rel || null, p_b: b,
    p_group_id: groupId, p_new_group_name: newGroupName, p_kind: kind,
  });
  if (error) throw error;
  return data;
}

// Ganti hubungan dua anggota satu grup. Tanpa migrasi baru, ditulis langsung
// (hanya hubungan dasar yang diterima database lama).
export async function setRelation(clinicId, groupId, aMember, rel, bMember, schemaReady = true) {
  if (schemaReady) {
    const { error } = await supabase.rpc('family_set_relation', {
      p_group_id: groupId, p_a_member: aMember, p_rel: rel || null, p_b_member: bMember,
    });
    if (error) throw error;
    return;
  }
  const del = await supabase.from('family_relations').delete().eq('group_id', groupId)
    .or(`and(from_member_id.eq.${aMember},to_member_id.eq.${bMember}),and(from_member_id.eq.${bMember},to_member_id.eq.${aMember})`);
  if (del.error) throw del.error;
  if (!rel) return;
  const [stored, swap] = toStored(rel);
  const { error } = await supabase.from('family_relations').insert({
    clinic_id: clinicId, group_id: groupId,
    from_member_id: swap ? bMember : aMember,
    to_member_id: swap ? aMember : bMember,
    relation: stored,
  });
  if (error) throw error;
}

export async function createGroup(clinicId, name, kind, schemaReady = true) {
  const row = { clinic_id: clinicId, name: name.trim() };
  if (schemaReady) row.kind = kind;
  const { data, error } = await supabase.from('family_groups').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function updateGroup(groupId, patch) {
  const { error } = await supabase.from('family_groups').update(patch).eq('id', groupId);
  if (error) throw error;
}

export async function addMember(clinicId, groupId, patientId) {
  const { data, error } = await supabase.from('family_members')
    .insert({ clinic_id: clinicId, group_id: groupId, patient_id: patientId })
    .select('id').single();
  if (error) throw error;
  return data.id;
}

export async function removeMember(memberId) {
  const { error } = await supabase.from('family_members').delete().eq('id', memberId);
  if (error) throw error;
}

export async function searchPatients(clinicId, q) {
  const { data, error } = await searchPatientsWith(q, (orFilter) => supabase
    .from('patients')
    .select('id, full_name, medical_record_number, status')
    .eq('clinic_id', clinicId)
    .or(orFilter)
    .order('full_name')
    .limit(8));
  if (error) throw error;
  return data || [];
}

// ───────── Turunan untuk tampilan ─────────

const TODAY = () => new Date();
const daysSince = (d) => (d ? Math.floor((TODAY() - new Date(`${d}T00:00:00`)) / 86400000) : null);

// aktif = paket aktif bersisa atau datang <= 30 hari; jeda 31-120 hari; lama > 120 hari / belum pernah.
export function memberStatus(stat) {
  if (!stat) return 'lama';
  if ((stat.pkg_remaining || 0) > 0) return 'aktif';
  const d = daysSince(stat.last_visit);
  if (d === null) return 'lama';
  if (d <= 30) return 'aktif';
  if (d <= 120) return 'jeda';
  return 'lama';
}

export function ageOf(birthDate) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  const t = TODAY();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a -= 1;
  return a >= 0 && a < 120 ? a : null;
}

export const shortName = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).join(' ');
};
export const initials = (name = '') => String(name).trim().split(/\s+/).filter(Boolean)
  .slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Gabungkan grup + statistik jadi model tampilan.
export function buildFamilies(groups, stats) {
  return groups.map((g) => {
    const members = g.members.map((m) => {
      const s = stats[m.patient_id];
      const p = m.patients;
      return {
        memberId: m.id,
        patientId: m.patient_id,
        name: p.full_name,
        short: shortName(p.full_name),
        ini: initials(p.full_name),
        gender: p.gender,
        age: ageOf(p.birth_date),
        rm: p.medical_record_number,
        inactive: p.status && p.status !== 'aktif',
        visits: s?.visits || 0,
        spend: Number(s?.spend || 0),
        first: s?.first_visit || null,
        last: s?.last_visit || null,
        days: daysSince(s?.last_visit),
        therapist: s?.therapist || null,
        pkg: s?.pkg_name ? { name: s.pkg_name, remaining: s.pkg_remaining, total: s.pkg_total } : null,
        status: memberStatus(s),
      };
    }).sort((x, y) => String(x.first || '9999').localeCompare(String(y.first || '9999')));
    const active = members.filter((m) => m.status === 'aktif').length;
    const last = members.reduce((acc, m) => (m.last && (!acc || m.last > acc) ? m.last : acc), null);
    return {
      id: g.id,
      name: g.name,
      notes: g.notes,
      kind: g.kind,
      members,
      relations: g.relations,
      size: members.length,
      active,
      visits: members.reduce((n, m) => n + m.visits, 0),
      spend: members.reduce((n, m) => n + m.spend, 0),
      last,
      status: active ? 'aktif' : (members.some((m) => m.status === 'jeda') ? 'jeda' : 'lama'),
    };
  });
}

export async function fetchMonthlyVisits(clinicId) {
  const { data, error } = await supabase.rpc('family_monthly_visits', { p_clinic_id: clinicId });
  if (error) {
    if (isMissingSchema(error)) return [];
    throw error;
  }
  return data || [];
}
