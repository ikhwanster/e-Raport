import { useEffect, useState } from 'react';
import { Download, Edit3, CheckCircle2, FileText } from 'lucide-react';
import { LEVEL_META, SCHOOL_IDENTITY, type ReportCard } from '../types/raport';
import { SchoolEmblem } from './SchoolEmblem';
import { exportReportCardPdf } from '../lib/raportPdf';

interface ReportDocumentViewProps {
  report: ReportCard;
  isTeacherMode: boolean;
  onEditReport?: () => void;
  onSubmitParentReflection?: (reflection: string, signerName: string) => Promise<void>;
}

export function ReportDocumentView({
  report,
  isTeacherMode,
  onEditReport,
  onSubmitParentReflection,
}: ReportDocumentViewProps) {
  const [reflectionDraft, setReflectionDraft] = useState(report.parentReflection || '');
  const [signerDraft, setSignerDraft] = useState(report.parentSignerName || '');
  const [savingReflection, setSavingReflection] = useState(false);
  const [reflectionSaved, setReflectionSaved] = useState(false);

  useEffect(() => {
    setReflectionDraft(report.parentReflection || '');
    setSignerDraft(report.parentSignerName || '');
    setReflectionSaved(false);
  }, [report.id, report.parentReflection, report.parentSignerName]);

  const handleReflectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitParentReflection || !reflectionDraft.trim()) return;
    setSavingReflection(true);
    setReflectionSaved(false);
    try {
      await onSubmitParentReflection(reflectionDraft, signerDraft);
      setReflectionSaved(true);
    } finally {
      setSavingReflection(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-800">
              {report.status === 'published' ? 'Diterbitkan' : 'Draf Guru'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Kelompok {report.className}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Semester {report.semesterLabel}</span>
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
            Raport Resmi — {report.studentName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isTeacherMode && onEditReport && (
            <button
              type="button"
              onClick={onEditReport}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-4 h-4" />
              Edit Raport
            </button>
          )}
          <button
            type="button"
            onClick={() => exportReportCardPdf(report)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Unduh PDF Resmi
          </button>
        </div>
      </div>

      {/* Official Report Card Document Sheet */}
      <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* School Letterhead (Kop Surat) */}
        <div className="px-6 py-6 sm:px-8 border-b-2 border-slate-800 bg-white">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            <SchoolEmblem size={68} />
            <div className="flex-1">
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-violet-800 tracking-tight">
                {SCHOOL_IDENTITY.fullTitle}
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-700 mt-1">
                {SCHOOL_IDENTITY.addressLine1}, {SCHOOL_IDENTITY.addressLine2}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                Email: {SCHOOL_IDENTITY.email} · NPSN: {SCHOOL_IDENTITY.npsn} · Akreditasi: {SCHOOL_IDENTITY.accreditation}
              </p>
            </div>
          </div>
        </div>

        {/* Identity Table */}
        <div className="px-6 py-6 sm:px-8 border-b border-slate-200">
          <div className="bg-slate-100 border border-slate-300 px-4 py-2 text-center font-display text-sm font-semibold text-slate-900">
            Laporan Perkembangan Anak Didik
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 border-x border-b border-slate-300 text-sm">
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200 md:border-r">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Nama Sekolah
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900">{report.schoolName}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Kelompok
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900">{report.className}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200 md:border-r">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Nama Siswa
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900">{report.studentName}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Usia
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900 tabular-nums">{report.ageLabel}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200 md:border-r">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Semester / TA
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900 tabular-nums">{report.semesterLabel}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b border-slate-200">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Tinggi Badan
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900 font-mono tabular-nums">
                {report.heightCm} cm
              </span>
            </div>
            <div className="grid grid-cols-[140px_1fr] border-b md:border-b-0 border-slate-200 md:border-r">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Guru Kelas
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900">{report.teacherName}</span>
            </div>
            <div className="grid grid-cols-[140px_1fr]">
              <span className="px-3 py-2 font-medium text-slate-600 bg-slate-50 border-r border-slate-200">
                Berat Badan
              </span>
              <span className="px-3 py-2 font-semibold text-slate-900 font-mono tabular-nums">
                {report.weightKg} kg
              </span>
            </div>
          </div>
        </div>

        {/* 3 Elements of PAUD Development */}
        <div className="divide-y divide-slate-200">
          {[
            {
              index: '01',
              title: 'Nilai Agama dan Budi Pekerti',
              level: report.agamaLevel,
              narrative: report.agamaNarrative,
              summary: report.agamaSummary,
            },
            {
              index: '02',
              title: 'Jati Diri',
              level: report.jatiDiriLevel,
              narrative: report.jatiDiriNarrative,
              summary: report.jatiDiriSummary,
            },
            {
              index: '03',
              title: 'Dasar – dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni',
              level: report.literasiLevel,
              narrative: report.literasiNarrative,
              summary: report.literasiSummary,
            },
          ].map((sec) => {
            const meta = LEVEL_META[sec.level];
            return (
              <section key={sec.index} className="px-6 py-6 sm:px-8">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-4 border-b border-emerald-200">
                  <h4 className="font-display text-base font-semibold text-slate-900">
                    {sec.index}. {sec.title}
                  </h4>
                  <span
                    className="text-xs font-semibold whitespace-nowrap shrink-0"
                    style={{ color: meta.color }}
                  >
                    Capaian: {meta.label} ({meta.shortLabel})
                  </span>
                </div>

                <div className="space-y-3 text-sm sm:text-[15px] leading-relaxed text-slate-700 max-w-[75ch]">
                  {sec.narrative
                    .split(/\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                </div>

                {sec.summary && (
                  <p className="mt-4 text-sm sm:text-[15px] leading-relaxed font-semibold text-sky-800 max-w-[75ch]">
                    {sec.summary}
                  </p>
                )}
              </section>
            );
          })}
        </div>

        {/* Refleksi Guru & Refleksi Orang Tua */}
        <div className="px-6 py-6 sm:px-8 bg-slate-50 border-t border-slate-200 space-y-6">
          <div>
            <h4 className="font-display text-base font-semibold text-slate-900 mb-2">
              Refleksi Guru
            </h4>
            <div className="bg-white border border-slate-200 rounded-lg p-4 text-sm leading-relaxed text-slate-700">
              {report.teacherReflection || 'Belum ada refleksi guru.'}
            </div>
          </div>

          <div>
            <h4 className="font-display text-base font-semibold text-slate-900 mb-2">
              Refleksi Orang Tua
            </h4>
            {!isTeacherMode && onSubmitParentReflection ? (
              <form onSubmit={handleReflectionSubmit} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                <div>
                  <label htmlFor="parent-reflection" className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggapan & Harapan Orang Tua / Wali Murid
                  </label>
                  <textarea
                    id="parent-reflection"
                    rows={3}
                    value={reflectionDraft}
                    onChange={(e) => setReflectionDraft(e.target.value)}
                    placeholder="Tuliskan refleksi, pengamatan perkembangan ananda di rumah, atau harapan orang tua..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
                    required
                  />
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1 max-w-xs">
                    <label htmlFor="parent-signer" className="block text-xs font-medium text-slate-600 mb-1">
                      Nama Orang Tua / Wali Penanda Tangan
                    </label>
                    <input
                      id="parent-signer"
                      type="text"
                      value={signerDraft}
                      onChange={(e) => setSignerDraft(e.target.value)}
                      placeholder="Contoh: Ibu / Bapak ..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingReflection || !reflectionDraft.trim()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-4 h-4" />
                    {savingReflection ? 'Menyimpan...' : 'Simpan Refleksi Orang Tua'}
                  </button>
                </div>
                {reflectionSaved && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Refleksi orang tua berhasil disimpan dan dikirim ke Guru Kelas.
                  </p>
                )}
              </form>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-4 text-sm leading-relaxed text-slate-700">
                {report.parentReflection ? (
                  <p>{report.parentReflection}</p>
                ) : (
                  <p className="text-slate-400 italic">
                    Menunggu pengisian refleksi oleh Orang Tua / Wali Murid.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Ketidakhadiran / Absensi */}
          <div className="grid grid-cols-3 border border-slate-300 rounded-lg overflow-hidden bg-white text-center">
            <div className="p-3 border-r border-slate-200">
              <p className="text-xs font-semibold text-slate-600">Sakit</p>
              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                {report.sickDays > 0 ? report.sickDays : '-'}
              </p>
            </div>
            <div className="p-3 border-r border-slate-200">
              <p className="text-xs font-semibold text-slate-600">Izin</p>
              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                {report.permitDays > 0 ? report.permitDays : '-'}
              </p>
            </div>
            <div className="p-3">
              <p className="text-xs font-semibold text-slate-600">Tanpa Keterangan</p>
              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                {report.absentDays > 0 ? report.absentDays : '-'}
              </p>
            </div>
          </div>

          {/* Signatures */}
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-sm">
            <div>
              <p className="font-medium text-slate-600">Orang Tua Murid / Wali Murid</p>
              <div className="h-14" />
              <p className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4">
                {report.parentSignerName || '........................................'}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-600">Mengetahui, Kepala {report.schoolName}</p>
              <div className="h-14" />
              <p className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4">
                {report.principalName}
              </p>
              <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                NUPTK: {report.principalNuptk || '-'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {report.reportCity}, {report.reportDate}
              </p>
              <p className="font-medium text-slate-600">Guru Kelas Kelompok {report.className}</p>
              <div className="h-10" />
              <p className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4">
                {report.teacherName}
              </p>
              <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                NUPTK: {report.teacherNuptk || '-'}
              </p>
            </div>
          </div>
        </div>

        {/* Purple Official Footer Banner */}
        <div className="bg-violet-800 px-6 py-3 text-right">
          <span className="font-display text-xs font-bold tracking-wide text-white italic">
            BKB PAUD PELANGI BANGSA
          </span>
        </div>
      </article>
    </div>
  );
}
