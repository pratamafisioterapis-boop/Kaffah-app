// Bentuk data PDF Laporan Terapi dari baris database. Dipakai tombol PDF staf (api.js) dan halaman review owner
// (/tinjau), supaya keduanya menghasilkan PDF yang sama. Murni, tanpa jaringan.

/** Baris diagnosis_education + education_lists -> { kunci: { name, advice, what, cause, recovery, do, avoid, red } } */
export const petakanEdukasi = (rows, listRows) => {
  const lists = Object.fromEntries((listRows || []).map((l) => [l.id, l.items]));
  return Object.fromEntries((rows || []).map((r) => [r.diagnosis_key, {
    name: r.display_name,
    advice: r.advice,
    what: r.what,
    cause: r.cause,
    recovery: r.recovery,
    do: lists[r.do_list] || [],
    avoid: lists[r.avoid_list] || [],
    red: lists[r.red_list] || [],
  }]));
};

/** Baris diagnosis_case_explanation -> { kunci: { overview, mechanism, causes, risks, refs } } */
export const petakanPenjelasan = (rows) => Object.fromEntries((rows || []).map((r) => [r.diagnosis_key, {
  overview: r.overview,
  mechanism: r.mechanism,
  causes: r.causes || [],
  risks: r.risk_factors || [],
  refs: Array.isArray(r.references_json) ? r.references_json : [],
}]));

/** Baris plan_exercises -> { id: { n, g, h, d, p, c, t, fr } } */
export const petakanLatihan = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, {
  n: r.name, g: r.grp, h: r.how_to, d: r.dose, p: r.progression, c: r.caution, t: r.exercise_type, fr: r.default_freq,
}]));
