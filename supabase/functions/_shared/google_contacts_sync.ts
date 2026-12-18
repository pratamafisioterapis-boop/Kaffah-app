// Sinkron satu nomor HP pasien ke Google Kontak (People API).
// Dipakai fungsi google-contacts-sync. Tanpa Deno API supaya bisa dites dengan Node + fetch palsu.
//
// Aturan aman:
// - Nomor yang dilindungi (kontak pribadi Pak Adi, mis. "mamak") tidak pernah disentuh.
// - Kontak yang sudah ada dengan nomor itu tapi namanya tanpa "Px." dianggap kontak pribadi: tidak diubah
//   dan tidak dibuatkan kontak kedua.
// - Kontak tidak pernah dihapus, walau pasien di nomor itu sudah tidak aktif.

import {
  buildContactName,
  CONTACT_LABEL,
  type ContactPatient,
  normalizePhone,
  PROTECTED_PHONES,
} from "./google_contact_name.ts";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const PEOPLE = "https://people.googleapis.com/v1";
const PERSON_FIELDS = "names,phoneNumbers,memberships";

export class GoogleApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Person = {
  resourceName: string;
  etag?: string;
  names?: { displayName?: string; givenName?: string; unstructuredName?: string }[];
  phoneNumbers?: { value?: string; canonicalForm?: string }[];
  memberships?: { contactGroupMembership?: { contactGroupResourceName?: string } }[];
};

export function personName(p: Person | null | undefined): string {
  const n = p?.names?.[0];
  return (n?.displayName || n?.unstructuredName || n?.givenName || "").trim();
}

export function personPhoneKeys(p: Person): string[] {
  const keys = new Set<string>();
  for (const ph of p.phoneNumbers || []) {
    for (const raw of [ph.canonicalForm, ph.value]) {
      const k = normalizePhone(raw);
      if (k) keys.add(k);
    }
  }
  return [...keys];
}

/** Kontak buatan sinkron / impor "Pasien Kaffah Px" selalu memuat "Px." di namanya. */
export function isPatientContactName(name: string): boolean {
  return /\bPx\./.test(name);
}

export async function refreshAccessToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string,
  f: FetchLike = fetch,
): Promise<string> {
  const r = await f("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    if (d.error === "invalid_grant") {
      throw new GoogleApiError(401, "Akses Google Kontak dicabut atau kedaluwarsa, hubungkan ulang di Pengaturan");
    }
    throw new GoogleApiError(r.status, `Token Google gagal: ${d.error_description || d.error || r.status}`);
  }
  return d.access_token as string;
}

export class PeopleClient {
  private groupRn: string | null = null;
  private index: Map<string, Person[]> | null = null;
  private token: string;
  private f: FetchLike;

  constructor(token: string, f: FetchLike = fetch) {
    this.token = token;
    this.f = f;
  }

  async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await this.f(`${PEOPLE}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    if (!r.ok) throw new GoogleApiError(r.status, `Google ${r.status}: ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }

  /** Label "Pasien Kaffah Px" (dibuat kalau belum ada). */
  async labelGroup(create = true): Promise<string | null> {
    if (this.groupRn) return this.groupRn;
    let pageToken = "";
    do {
      const q = new URLSearchParams({ pageSize: "1000", groupFields: "name,groupType" });
      if (pageToken) q.set("pageToken", pageToken);
      const d = await this.call<any>("GET", `contactGroups?${q}`);
      for (const g of d.contactGroups || []) {
        if (g.groupType === "USER_CONTACT_GROUP" && (g.name === CONTACT_LABEL || g.formattedName === CONTACT_LABEL)) {
          this.groupRn = g.resourceName;
          return this.groupRn;
        }
      }
      pageToken = d.nextPageToken || "";
    } while (pageToken);
    if (!create) return null;
    const g = await this.call<any>("POST", "contactGroups", { contactGroup: { name: CONTACT_LABEL } });
    this.groupRn = g.resourceName;
    return this.groupRn;
  }

  /** Semua kontak, dikelompokkan per nomor. Dimuat sekali per pemanggilan fungsi. */
  async phoneIndex(): Promise<Map<string, Person[]>> {
    if (this.index) return this.index;
    const idx = new Map<string, Person[]>();
    let pageToken = "";
    do {
      const q = new URLSearchParams({ pageSize: "1000", personFields: PERSON_FIELDS });
      if (pageToken) q.set("pageToken", pageToken);
      const d = await this.call<any>("GET", `people/me/connections?${q}`);
      for (const p of (d.connections || []) as Person[]) {
        for (const k of personPhoneKeys(p)) {
          const arr = idx.get(k) || [];
          arr.push(p);
          idx.set(k, arr);
        }
      }
      pageToken = d.nextPageToken || "";
    } while (pageToken);
    this.index = idx;
    return idx;
  }

  rememberInIndex(key: string, p: Person) {
    if (!this.index) return;
    const arr = (this.index.get(key) || []).filter((x) => x.resourceName !== p.resourceName);
    arr.push(p);
    this.index.set(key, arr);
  }

  async get(resourceName: string): Promise<Person | null> {
    try {
      return await this.call<Person>("GET", `${resourceName}?personFields=${PERSON_FIELDS}`);
    } catch (e) {
      if (e instanceof GoogleApiError && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }
  }

  async create(name: string, phoneKey: string, groupRn: string | null): Promise<Person> {
    const person: Record<string, unknown> = {
      names: [{ givenName: name }],
      phoneNumbers: [{ value: `+${phoneKey}`, type: "mobile" }],
    };
    if (groupRn) person.memberships = [{ contactGroupMembership: { contactGroupResourceName: groupRn } }];
    return await this.call<Person>("POST", `people:createContact?personFields=${PERSON_FIELDS}`, person);
  }

  async rename(p: Person, name: string): Promise<Person> {
    return await this.call<Person>(
      "PATCH",
      `${p.resourceName}:updateContact?updatePersonFields=names&personFields=${PERSON_FIELDS}`,
      { etag: p.etag, names: [{ givenName: name }] },
    );
  }

  async addToGroup(groupRn: string, resourceName: string): Promise<void> {
    await this.call("POST", `${groupRn}/members:modify`, { resourceNamesToAdd: [resourceName] });
  }
}

export type SyncResult =
  | "created"
  | "updated"
  | "unchanged"
  | "skipped_protected"
  | "skipped_invalid_phone"
  | "skipped_no_active_patient"
  | "skipped_personal_contact";

export type SyncOutcome = {
  phone: string;
  result: SyncResult;
  contact_name: string;
  previous_name?: string | null;
  resource_name?: string | null;
  note?: string;
};

function inGroup(p: Person, groupRn: string | null): boolean {
  if (!groupRn) return true;
  return (p.memberships || []).some((m) => m.contactGroupMembership?.contactGroupResourceName === groupRn);
}

/**
 * Samakan kontak Google untuk satu nomor dengan data pasien.
 * `patients` = semua pasien klinik dengan nomor itu (aktif maupun tidak).
 * `linkedResource` = kontak yang dulu dipakai untuk nomor ini (dari google_contact_links), kalau ada.
 * dryRun = hanya hitung apa yang akan dilakukan, tanpa menulis ke Google.
 */
export async function syncPhone(
  client: PeopleClient,
  phoneKey: string,
  patients: ContactPatient[],
  linkedResource: string | null,
  dryRun = false,
): Promise<SyncOutcome> {
  const base = { phone: phoneKey };
  if (PROTECTED_PHONES.has(phoneKey)) {
    return { ...base, result: "skipped_protected", contact_name: "" };
  }
  if (!patients.some((p) => normalizePhone(p.phone) === phoneKey)) {
    return { ...base, result: "skipped_invalid_phone", contact_name: "" };
  }
  const name = buildContactName(patients);
  if (!name) return { ...base, result: "skipped_no_active_patient", contact_name: "" };

  // 1) Kontak yang tersambung sebelumnya, kalau masih ada dan masih memakai nomor ini.
  let target: Person | null = null;
  if (linkedResource) {
    const p = await client.get(linkedResource);
    if (p && personPhoneKeys(p).includes(phoneKey)) {
      const current = personName(p);
      if (current && !isPatientContactName(current)) {
        // Pak Adi mengganti nama kontak ini sendiri: jangan ditimpa.
        return {
          ...base,
          result: "skipped_personal_contact",
          contact_name: name,
          previous_name: current,
          resource_name: p.resourceName,
          note: "Nama kontak sudah diganti manual (tanpa Px.), dibiarkan",
        };
      }
      target = p;
    }
  }

  // 2) Cari di semua kontak berdasarkan nomor.
  if (!target) {
    const idx = await client.phoneIndex();
    const matches = idx.get(phoneKey) || [];
    const patientContacts = matches.filter((p) => isPatientContactName(personName(p)));
    if (patientContacts.length) {
      target = patientContacts[0];
    } else if (matches.length) {
      return {
        ...base,
        result: "skipped_personal_contact",
        contact_name: name,
        previous_name: personName(matches[0]),
        resource_name: matches[0].resourceName,
        note: "Nomor sudah tersimpan dengan nama pribadi (tanpa Px.), dibiarkan",
      };
    }
  }

  const groupRn = dryRun ? await client.labelGroup(false) : await client.labelGroup(true);

  if (!target) {
    if (dryRun) return { ...base, result: "created", contact_name: name, note: "uji coba, belum ditulis" };
    const created = await client.create(name, phoneKey, groupRn);
    client.rememberInIndex(phoneKey, created);
    return { ...base, result: "created", contact_name: name, resource_name: created.resourceName };
  }

  const previous = personName(target);
  if (previous === name) {
    if (!dryRun && !inGroup(target, groupRn) && groupRn) await client.addToGroup(groupRn, target.resourceName);
    return { ...base, result: "unchanged", contact_name: name, previous_name: previous, resource_name: target.resourceName };
  }
  if (dryRun) {
    return {
      ...base,
      result: "updated",
      contact_name: name,
      previous_name: previous,
      resource_name: target.resourceName,
      note: "uji coba, belum ditulis",
    };
  }
  const updated = await client.rename(target, name);
  client.rememberInIndex(phoneKey, updated);
  if (!inGroup(updated, groupRn) && groupRn) await client.addToGroup(groupRn, updated.resourceName);
  return { ...base, result: "updated", contact_name: name, previous_name: previous, resource_name: updated.resourceName };
}
