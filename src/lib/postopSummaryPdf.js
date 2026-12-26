// Ringkasan pemulihan 1-2 halaman untuk dokter perujuk: kasus, fase, restriksi, tren pengukuran, program latihan.
import { supabase } from '@/lib/customSupabaseClient';
import { getCurrentProgram, programItemsOf } from '@/lib/homeProgram';
import { freqLabel } from '@/lib/exerciseFreq';
import { adalahEkstensi, kataEkstensi, kataUbah, selisihEkstensi } from '@/lib/romEkstensi';
import { latestPair, formatPostopAge, sideLabelsFor, episodeWords } from '@/lib/postop';

const ACCENT = [11, 111, 164];
const INK = [16, 36, 47];
const MUTED = [75, 98, 114];
const fmtNum = (n) => (n == null ? '-' : String(Number(Number(n).toFixed(2))));
const dmy = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };

const exerciseIds = (pd) => programItemsOf(pd)
  .map((i) => ({ id: i.id, dose: [i.dose, freqLabel(i.freq)].filter(Boolean).join(' · ') }));

// Program latihan terbaru sejak tanggal mulai kasus: home program bila itu yang berlaku, selain itu dari rekam medis.
const loadProgram = async (episode) => {
  const { data: running } = await getCurrentProgram(episode.patient_id);
  const { data: recs } = await supabase.from('medical_records').select('created_at, plan_data')
    .eq('patient_id', episode.patient_id).gte('created_at', `${episode.surgery_date}T00:00:00`)
    .order('created_at', { ascending: false }).limit(30);
  const rec = running?.source === 'home' ? { created_at: running.prescribed_at, plan_data: running.expired ? {} : running.plan_data }
    : (recs || []).find((r) => exerciseIds(r.plan_data).length > 0);
  if (!rec || !exerciseIds(rec.plan_data).length) return { date: null, items: [] };
  const items = exerciseIds(rec.plan_data);
  const { data: ex } = await supabase.from('plan_exercises').select('id, name').in('id', items.map((i) => i.id));
  const names = Object.fromEntries((ex || []).map((e) => [e.id, e.name]));
  return { date: rec.created_at, items: items.map((i) => ({ name: names[i.id] || 'Latihan', dose: i.dose })) };
};

// opts: { episode, clinicName, template (efektif), defByCode, seriesByCode, today, therapistName }
export const buildPostopSummaryPdf = async (opts) => {
  const { episode, clinicName, template, defByCode, seriesByCode, today, therapistName } = opts;
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const program = await loadProgram(episode);

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 16;
  const words = episodeWords(episode);
  const patient = episode.patients || {};
  let y = 0;

  // Kepala
  doc.setFillColor(...ACCENT);
  doc.rect(0, 0, W, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('Ringkasan Pemulihan Pasien', M, 12);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(clinicName || '', M, 19);
  doc.text(`Dicetak ${dmy(today)}`, W - M, 19, { align: 'right' });
  y = 36;

  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
  doc.text(patient.full_name || '-', M, y);
  y += 6;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...MUTED);
  const age = patient.birth_date ? `${dmy(patient.birth_date)}` : '';
  doc.text([patient.medical_record_number ? `No. RM ${patient.medical_record_number}` : '', age ? `Lahir ${age}` : ''].filter(Boolean).join('  ·  '), M, y);
  y += 8;

  const phases = Array.isArray(template?.phases) ? template.phases : [];
  const activePhase = phases.find((p) => p.key === episode.phase_key);
  const info = [
    ['Kasus', `${String(episode.procedure_name || '').replace(/\s*\(kombinasi\)/i, '').trim()}${episode.laterality ? ` (${episode.laterality === 'left' ? 'kiri' : episode.laterality === 'right' ? 'kanan' : episode.laterality === 'both' ? 'dua sisi' : 'tengah'})` : ''}`],
    [words.date, dmy(episode.surgery_date)],
    ['Lama pemulihan', `${formatPostopAge(episode.surgery_date, today)} ${words.since}`],
    ['Fase saat ini', activePhase?.label || 'Belum ditetapkan'],
  ];
  if (episode.surgeon) info.push([episode.episode_type === 'conservative' ? 'Perujuk' : 'Operator', episode.surgeon]);
  autoTable(doc, {
    startY: y, body: info, theme: 'plain', margin: { left: M, right: M },
    styles: { fontSize: 10, cellPadding: 1.4, textColor: INK },
    columnStyles: { 0: { cellWidth: 38, textColor: MUTED }, 1: { fontStyle: 'bold' } },
  });
  y = doc.lastAutoTable.finalY + 4;

  if (episode.surgeon_restrictions) {
    const lines = doc.splitTextToSize(episode.surgeon_restrictions, W - 2 * M - 8);
    const h = 8 + lines.length * 4.6;
    doc.setFillColor(253, 236, 234);
    doc.roundedRect(M, y, W - 2 * M, h, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(150, 40, 30);
    doc.text('Restriksi', M + 4, y + 5.5);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...INK);
    doc.text(lines, M + 4, y + 10.5);
    y += h + 9;
  }

  // Pengukuran: tabel awal -> terbaru
  const sideLabels = sideLabelsFor(episode);
  const codes = Object.keys(seriesByCode).filter((c) => defByCode[c]);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK);
  doc.text('Perkembangan pengukuran', M, y); y += 2;
  if (codes.length === 0) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...MUTED);
    doc.text('Belum ada pengukuran yang dicatat.', M, y + 6); y += 12;
  } else {
    const rows = codes.map((c) => {
      const def = defByCode[c]; const s = seriesByCode[c];
      const main = s.operated.length ? s.operated : s.na;
      const first = main[0]; const last = main[main.length - 1];
      const pair = latestPair(s, def);
      const unit = def.unit ? ` ${def.unit}` : '';
      const delta = first && last && main.length > 1 ? last.value - first.value : null;
      if (adalahEkstensi(def)) return [
        def.name,
        first ? `${kataEkstensi(first.value)}\n${dmy(first.date)}` : '-',
        last ? `${kataEkstensi(last.value)}\n${dmy(last.date)}` : '-',
        delta == null ? '-' : kataUbah(delta),
        pair?.contra ? `${sideLabels.contralateral}: ${kataEkstensi(pair.contra.value)}${pair.operated ? `\nSelisih ${fmtNum(selisihEkstensi(pair.operated.value, pair.contra.value))} derajat` : ''}` : '-',
      ];
      return [
        def.name,
        first ? `${fmtNum(first.value)}${unit}\n${dmy(first.date)}` : '-',
        last ? `${fmtNum(last.value)}${unit}\n${dmy(last.date)}` : '-',
        delta == null ? '-' : `${delta > 0 ? '+' : ''}${fmtNum(delta)}${unit}`,
        pair?.contra ? `${sideLabels.contralateral}: ${fmtNum(pair.contra.value)}${unit}${pair.lsi != null ? `\nLSI ${Math.round(pair.lsi)}%` : ''}` : '-',
      ];
    });
    autoTable(doc, {
      startY: y + 2, margin: { left: M, right: M },
      head: [['Pengukuran', 'Awal', 'Terbaru', 'Perubahan', 'Sisi sehat']], body: rows,
      styles: { fontSize: 9, cellPadding: 2, textColor: INK, valign: 'middle' },
      headStyles: { fillColor: ACCENT, textColor: 255 },
      alternateRowStyles: { fillColor: [237, 243, 247] },
    });
    y = doc.lastAutoTable.finalY + 6;

    // Grafik garis kecil, dua per baris
    const boxW = (W - 2 * M - 6) / 2; const boxH = 34;
    codes.forEach((c, i) => {
      const s = seriesByCode[c]; const def = defByCode[c];
      const pts = s.operated.length ? s.operated : s.na;
      if (pts.length < 2) return;
      const col = i % 2;
      if (col === 0 && y + boxH + 4 > 280) { doc.addPage(); y = M; }
      const x0 = M + col * (boxW + 6);
      const gy = y;
      doc.setDrawColor(213, 225, 232); doc.roundedRect(x0, gy, boxW, boxH, 2, 2);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...INK);
      doc.text(def.name, x0 + 3, gy + 5);
      const vals = pts.map((p) => p.value);
      const lo = Math.min(...vals); const hi = Math.max(...vals); const span = hi - lo || 1;
      const px = (k) => x0 + 4 + (k * (boxW - 8)) / (pts.length - 1);
      const py = (v) => gy + boxH - 5 - ((v - lo) * (boxH - 16)) / span;
      doc.setDrawColor(...ACCENT); doc.setLineWidth(0.6);
      for (let k = 1; k < pts.length; k += 1) doc.line(px(k - 1), py(vals[k - 1]), px(k), py(vals[k]));
      doc.setFillColor(...ACCENT);
      pts.forEach((p, k) => doc.circle(px(k), py(p.value), 0.9, 'F'));
      doc.setLineWidth(0.2); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
      if (!adalahEkstensi(def)) doc.text(`${fmtNum(vals[0])} ke ${fmtNum(vals[vals.length - 1])}${def.unit ? ` ${def.unit}` : ''}`, x0 + boxW - 3, gy + 5, { align: 'right' });
      if (col === 1 || i === codes.length - 1) y += boxH + 4;
    });
    if (codes.length % 2 === 1 && codes.length > 0) { /* baris terakhir sudah dimajukan */ }
  }

  // Program latihan
  y += 4;
  if (y + 30 > 285) { doc.addPage(); y = M + 4; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK);
  doc.text('Program latihan saat ini', M, y);
  if (program.items.length === 0) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...MUTED);
    doc.text('Belum ada program latihan yang diberikan.', M, y + 7); y += 12;
  } else {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text(`Diberikan ${dmy(program.date)}`, W - M, y, { align: 'right' });
    autoTable(doc, {
      startY: y + 2, margin: { left: M, right: M },
      head: [['Latihan', 'Dosis']], body: program.items.map((i) => [i.name, i.dose || '-']),
      styles: { fontSize: 9, cellPadding: 2, textColor: INK },
      headStyles: { fillColor: ACCENT, textColor: 255 },
    });
    y = doc.lastAutoTable.finalY + 6;
  }

  // Kaki halaman
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(`${therapistName ? `Fisioterapis: ${therapistName}  ·  ` : ''}Halaman ${p} dari ${pages}`, W / 2, 291, { align: 'center' });
  }
  return doc;
};

export const downloadPostopSummary = async (opts) => {
  const doc = await buildPostopSummaryPdf(opts);
  const name = String(opts.episode.patients?.full_name || 'pasien').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
  doc.save(`Ringkasan_Pemulihan_${name}.pdf`);
};
