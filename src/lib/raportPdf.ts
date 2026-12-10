import { jsPDF } from 'jspdf';
import {
  formatMonthLabel,
  LEVEL_META,
  SCHOOL_IDENTITY,
  scoreToLevel,
  type AssessmentPoint,
  type ClassGroup,
  type ReportCard,
  type Student,
} from '../types/raport';

const LOGO_URL = '/assets/aistudio/Logo_PAUD_PNG_3f6470b2.png';
let cachedLogoDataUrl: string | null = null;

async function getSchoolLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  try {
    const res = await fetch(LOGO_URL);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    return null;
  }
}

function drawSchoolHeader(doc: jsPDF, logoDataUrl: string | null): number {
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 16, 11.5, 26, 21.5);
  } else {
    doc.setFillColor(126, 34, 206);
    doc.roundedRect(14, 20, 28, 8, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.text('PELANGI BANGSA', 28, 25, { align: 'center' });
  }

  doc.setTextColor(126, 34, 206);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(SCHOOL_IDENTITY.fullTitle, 118, 16.5, { align: 'center' });

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(SCHOOL_IDENTITY.addressLine1, 118, 21.5, { align: 'center' });
  doc.text(SCHOOL_IDENTITY.addressLine2, 118, 25.5, { align: 'center' });
  doc.text(`Email : ${SCHOOL_IDENTITY.email}`, 118, 29.5, { align: 'center' });
  doc.text(`NPSN : ${SCHOOL_IDENTITY.npsn}, Akreditasi : ${SCHOOL_IDENTITY.accreditation}`, 118, 33.5, {
    align: 'center',
  });

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.6);
  doc.line(15, 36.5, 195, 36.5);
  return 41;
}

function drawSchoolFooter(doc: jsPDF): void {
  doc.setFillColor(126, 34, 206);
  doc.rect(0, 284, 210, 13, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(10);
  doc.text('BKB PAUD PELANGI BANGSA', 194, 292, { align: 'right' });
}

function drawSectionBanner(doc: jsPDF, y: number, title: string): number {
  doc.setFillColor(115, 224, 128);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.rect(15, y, 180, 10, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const lines = doc.splitTextToSize(title, 170) as string[];
  if (lines.length === 1) {
    doc.text(lines[0], 105, y + 6.5, { align: 'center' });
  } else {
    doc.setFontSize(9.5);
    doc.text(lines[0], 105, y + 4.2, { align: 'center' });
    doc.text(lines[1], 105, y + 8.4, { align: 'center' });
  }
  return y + 10;
}

function drawNarrativeBox(
  doc: jsPDF,
  startY: number,
  narrative: string,
  summary: string,
  maxBoxBottom: number
): void {
  const paddingX = 5;
  const contentWidth = 170;
  const boxHeight = maxBoxBottom - startY;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.rect(15, startY, 180, boxHeight, 'S');

  let cursorY = startY + 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);

  const paragraphs = narrative
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    const wrapped = doc.splitTextToSize(para, contentWidth) as string[];
    for (const line of wrapped) {
      if (cursorY > maxBoxBottom - 28) break;
      doc.text(line, 15 + paddingX, cursorY);
      cursorY += 5;
    }
    cursorY += 3;
  }

  if (summary.trim()) {
    cursorY += 1;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(3, 105, 161);
    const wrappedSummary = doc.splitTextToSize(summary.trim(), contentWidth) as string[];
    for (const line of wrappedSummary) {
      if (cursorY > maxBoxBottom - 4) break;
      doc.text(line, 15 + paddingX, cursorY);
      cursorY += 5;
    }
  }
}

export async function exportReportCardPdf(report: ReportCard): Promise<void> {
  const logoDataUrl = await getSchoolLogoDataUrl();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // ==================== PAGE 1 ====================
  let y = drawSchoolHeader(doc, logoDataUrl);

  // Title banner
  doc.setFillColor(226, 232, 240);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.rect(15, y, 180, 9, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Laporan Perkembangan Anak Didik', 105, y + 6, { align: 'center' });
  y += 9;

  // Identity 2-column table
  const rows: [string, string, string, string][] = [
    ['Nama Sekolah', report.schoolName, 'Kelompok', report.className],
    ['Nama Siswa', report.studentName, 'Usia', report.ageLabel],
    ['Semester / TA', report.semesterLabel, 'Tinggi Badan', `${report.heightCm} cm`],
    ['Guru Kelas', report.teacherName, 'Berat Badan', `${report.weightKg} kg`],
  ];

  const colWidths = [32, 68, 32, 48];
  const rowH = 7;
  for (const r of rows) {
    let x = 15;
    r.forEach((cell, idx) => {
      doc.setDrawColor(100, 116, 139);
      doc.rect(x, y, colWidths[idx], rowH, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      const text = doc.splitTextToSize(cell, colWidths[idx] - 3)[0] || '';
      doc.text(text, x + 2, y + 4.8);
      x += colWidths[idx];
    });
    y += rowH;
  }

  y += 2;
  y = drawSectionBanner(doc, y, 'Nilai Agama dan Budi Pekerti');
  drawNarrativeBox(doc, y, report.agamaNarrative, report.agamaSummary, 272);
  drawSchoolFooter(doc);

  // ==================== PAGE 2 ====================
  doc.addPage();
  y = drawSchoolHeader(doc, logoDataUrl);
  y = drawSectionBanner(doc, y, 'Jati Diri');
  drawNarrativeBox(doc, y, report.jatiDiriNarrative, report.jatiDiriSummary, 272);
  drawSchoolFooter(doc);

  // ==================== PAGE 3 ====================
  doc.addPage();
  y = drawSchoolHeader(doc, logoDataUrl);
  y = drawSectionBanner(doc, y, 'Dasar – dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni');
  drawNarrativeBox(doc, y, report.literasiNarrative, report.literasiSummary, 272);
  drawSchoolFooter(doc);

  // ==================== PAGE 4 ====================
  doc.addPage();
  y = drawSchoolHeader(doc, logoDataUrl);

  // Refleksi Guru
  y = drawSectionBanner(doc, y, 'Refleksi Guru');
  doc.setDrawColor(100, 116, 139);
  doc.rect(15, y, 180, 32, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  const teacherRefLines = doc.splitTextToSize(report.teacherReflection || '-', 170) as string[];
  teacherRefLines.slice(0, 5).forEach((line, idx) => {
    doc.text(line, 20, y + 7 + idx * 5.2);
  });
  y += 32;

  // Refleksi Orang Tua
  y = drawSectionBanner(doc, y, 'Refleksi Orang Tua');
  doc.setDrawColor(100, 116, 139);
  doc.rect(15, y, 180, 36, 'S');
  if (report.parentReflection.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const parentLines = doc.splitTextToSize(report.parentReflection.trim(), 170) as string[];
    parentLines.slice(0, 5).forEach((line, idx) => {
      doc.text(line, 20, y + 7 + idx * 5.2);
    });
  } else {
    doc.setDrawColor(148, 163, 184);
    for (let i = 0; i < 4; i++) {
      doc.text('..................................................................................................................................', 20, y + 8 + i * 7);
    }
  }
  y += 36;

  // Attendance table
  const attHeaders = ['Sakit', 'Izin', 'Tanpa Keterangan'];
  const attValues = [
    report.sickDays > 0 ? String(report.sickDays) : '-',
    report.permitDays > 0 ? String(report.permitDays) : '-',
    report.absentDays > 0 ? String(report.absentDays) : '-',
  ];
  for (let i = 0; i < 3; i++) {
    doc.setFillColor(219, 234, 254);
    doc.setDrawColor(100, 116, 139);
    doc.rect(15 + i * 60, y, 60, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(attHeaders[i], 15 + i * 60 + 30, y + 5.5, { align: 'center' });
  }
  y += 8;
  for (let i = 0; i < 3; i++) {
    doc.setDrawColor(100, 116, 139);
    doc.rect(15 + i * 60, y, 60, 8, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(attValues[i], 15 + i * 60 + 30, y + 5.5, { align: 'center' });
  }
  y += 18;

  // Signatures
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Orang Tua Murid / Wali Murid', 50, y + 4, { align: 'center' });
  doc.text(`${report.reportCity}, ${report.reportDate}`, 158, y, { align: 'center' });
  doc.text('Guru Kelas', 158, y + 5, { align: 'center' });
  doc.text(`Kelompok ${report.className}`, 158, y + 10, { align: 'center' });

  const signY = y + 32;
  doc.text(report.parentSignerName ? report.parentSignerName : '...........................................', 50, signY, {
    align: 'center',
  });
  doc.text(report.teacherName, 158, signY, { align: 'center' });
  doc.setLineWidth(0.3);
  doc.line(134, signY + 1, 182, signY + 1);
  doc.text(`NUPTK : ${report.teacherNuptk || '-'}`, 158, signY + 5.5, { align: 'center' });

  const prinY = signY + 18;
  doc.text('Mengetahui :', 105, prinY, { align: 'center' });
  doc.text(`Kepala ${report.schoolName}`, 105, prinY + 5, { align: 'center' });
  doc.text(report.principalName, 105, prinY + 26, { align: 'center' });
  doc.line(80, prinY + 27, 130, prinY + 27);
  doc.text(`NUPTK: ${report.principalNuptk || '-'}`, 105, prinY + 31.5, { align: 'center' });

  drawSchoolFooter(doc);

  const safeFile = report.studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Raport_${safeFile}_Sem${report.semester}.pdf`);
}

export async function exportClassSummaryPdf(
  classGroup: ClassGroup,
  students: Student[],
  assessments: AssessmentPoint[]
): Promise<void> {
  const logoDataUrl = await getSchoolLogoDataUrl();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = drawSchoolHeader(doc, logoDataUrl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Rekap Perkembangan Belajar — Kelompok ${classGroup.name}`, 15, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Semester ${classGroup.semester} · TA ${classGroup.academicYear} · Guru Kelas: ${classGroup.teacherName}`,
    15,
    y + 10
  );
  y += 16;

  // Table header
  const cols = [
    { label: 'No', w: 10 },
    { label: 'Nama Siswa', w: 54 },
    { label: 'Usia / TB / BB', w: 38 },
    { label: 'Agama', w: 24 },
    { label: 'Jati Diri', w: 24 },
    { label: 'Literasi & STEM', w: 30 },
  ];
  let x = 15;
  for (const col of cols) {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.rect(x, y, col.w, 8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(col.label, x + 2, y + 5.2);
    x += col.w;
  }
  y += 8;

  students.forEach((stu, idx) => {
    if (y > 265) {
      drawSchoolFooter(doc);
      doc.addPage();
      y = drawSchoolHeader(doc, logoDataUrl) + 4;
    }
    const stuAss = assessments
      .filter((a) => a.studentId === stu.id)
      .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate));
    const latest = stuAss[0];
    const rowVals = [
      String(idx + 1),
      stu.fullName,
      `${stu.ageLabel} · ${stu.heightCm}cm/${stu.weightKg}kg`,
      latest ? `${LEVEL_META[scoreToLevel(latest.agamaScore)].shortLabel} (${latest.agamaScore.toFixed(1)})` : '-',
      latest ? `${LEVEL_META[scoreToLevel(latest.jatiDiriScore)].shortLabel} (${latest.jatiDiriScore.toFixed(1)})` : '-',
      latest
        ? `${LEVEL_META[scoreToLevel(latest.literasiStemScore)].shortLabel} (${latest.literasiStemScore.toFixed(1)})`
        : '-',
    ];

    let cx = 15;
    rowVals.forEach((val, cIdx) => {
      doc.setDrawColor(203, 213, 225);
      doc.rect(cx, y, cols[cIdx].w, 8, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      const clipped = doc.splitTextToSize(val, cols[cIdx].w - 3)[0] || '';
      doc.text(clipped, cx + 2, y + 5.2);
      cx += cols[cIdx].w;
    });
    y += 8;
  });

  drawSchoolFooter(doc);
  doc.save(`Rekap_Kelas_${classGroup.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`);
}

export async function exportMonthlyAttendancePdf(
  classLabel: string,
  monthKey: string,
  rows: Array<{
    student: Student;
    effectiveDays: number;
    hadirDays: number;
    sickDays: number;
    permitDays: number;
    absentDays: number;
    ratePercent: number;
    note: string;
  }>,
  teacherName?: string
): Promise<void> {
  const logoDataUrl = await getSchoolLogoDataUrl();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = drawSchoolHeader(doc, logoDataUrl);
  const monthLabel = formatMonthLabel(monthKey);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Rekapitulasi Kehadiran & Absensi Bulanan — ${classLabel}`, 15, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Bulan: ${monthLabel}${teacherName ? ` · Guru Kelas: ${teacherName}` : ''} · Total Siswa: ${rows.length}`,
    15,
    y + 10
  );
  y += 16;

  const cols = [
    { label: 'No', w: 10 },
    { label: 'Nama Siswa', w: 52 },
    { label: 'Efektif', w: 14 },
    { label: 'Hadir', w: 14 },
    { label: 'Sakit', w: 14 },
    { label: 'Izin', w: 14 },
    { label: 'Alpa', w: 14 },
    { label: 'Kehadiran', w: 22 },
    { label: 'Evaluasi / Catatan', w: 26 },
  ];

  const drawTableHeader = (startY: number) => {
    let hx = 15;
    for (const col of cols) {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(148, 163, 184);
      doc.rect(hx, startY, col.w, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(col.label, hx + 1.5, startY + 5.2);
      hx += col.w;
    }
    return startY + 8;
  };

  y = drawTableHeader(y);

  let sumHadir = 0;
  let sumSakit = 0;
  let sumIzin = 0;
  let sumAlpa = 0;
  let sumRate = 0;

  rows.forEach((row, idx) => {
    if (y > 250) {
      drawSchoolFooter(doc);
      doc.addPage();
      y = drawSchoolHeader(doc, logoDataUrl) + 2;
      y = drawTableHeader(y);
    }

    sumHadir += row.hadirDays;
    sumSakit += row.sickDays;
    sumIzin += row.permitDays;
    sumAlpa += row.absentDays;
    sumRate += row.ratePercent;

    const evalLabel =
      row.ratePercent >= 90
        ? 'Sangat Baik'
        : row.ratePercent >= 75
          ? 'Baik'
          : row.effectiveDays > 0
            ? 'Perlu Perhatian'
            : '-';

    const vals = [
      String(idx + 1),
      row.student.fullName,
      String(row.effectiveDays),
      String(row.hadirDays),
      String(row.sickDays),
      String(row.permitDays),
      String(row.absentDays),
      `${row.ratePercent.toFixed(0)}%`,
      row.note.trim() || evalLabel,
    ];

    let cx = 15;
    vals.forEach((val, cIdx) => {
      doc.setDrawColor(203, 213, 225);
      doc.rect(cx, y, cols[cIdx].w, 8, 'S');
      doc.setFont('helvetica', cIdx === 1 ? 'bold' : 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const clipped = doc.splitTextToSize(val, cols[cIdx].w - 2.5)[0] || '';
      doc.text(clipped, cx + 1.5, y + 5.2);
      cx += cols[cIdx].w;
    });
    y += 8;
  });

  if (rows.length > 0) {
    const avgRate = sumRate / rows.length;
    const totals = [
      '',
      `Total / Rata-rata (${rows.length} siswa)`,
      '-',
      String(sumHadir),
      String(sumSakit),
      String(sumIzin),
      String(sumAlpa),
      `${avgRate.toFixed(1)}%`,
      avgRate >= 85 ? 'Kondusif' : 'Perlu Pantauan',
    ];
    let tx = 15;
    totals.forEach((val, cIdx) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(148, 163, 184);
      doc.rect(tx, y, cols[cIdx].w, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const clipped = doc.splitTextToSize(val, cols[cIdx].w - 2.5)[0] || '';
      doc.text(clipped, tx + 1.5, y + 5.2);
      tx += cols[cIdx].w;
    });
    y += 16;
  }

  if (y > 240) {
    drawSchoolFooter(doc);
    doc.addPage();
    y = drawSchoolHeader(doc, logoDataUrl) + 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Mengetahui,', 48, y, { align: 'center' });
  doc.text(`Kepala ${SCHOOL_IDENTITY.name}`, 48, y + 5, { align: 'center' });
  doc.text(`${SCHOOL_IDENTITY.city}, ${monthLabel}`, 158, y, { align: 'center' });
  doc.text('Guru Kelas / Pengampu', 158, y + 5, { align: 'center' });

  doc.text(SCHOOL_IDENTITY.principalName, 48, y + 26, { align: 'center' });
  doc.text(teacherName || 'Guru Kelas', 158, y + 26, { align: 'center' });

  drawSchoolFooter(doc);
  const safeSlug = classLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Absensi_${safeSlug}_${monthKey}.pdf`);
}
