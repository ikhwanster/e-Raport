import { useState } from 'react';
import { X, Send, Save } from 'lucide-react';
import {
  SCHOOL_IDENTITY,
  type ClassGroup,
  type DevelopmentalLevel,
  type ReportCard,
  type ReportStatus,
  type Student,
} from '../types/raport';

interface ReportEditorModalProps {
  student: Student;
  classGroup?: ClassGroup;
  existingReport?: ReportCard;
  onClose: () => void;
  onSave: (
    data: Omit<
      ReportCard,
      'id' | 'studentId' | 'classId' | 'teacherUid' | 'parentEmail' | 'parentUid' | 'createdAt' | 'updatedAt'
    >,
    notifyParent: boolean
  ) => Promise<void>;
}

const LEVELS: { value: DevelopmentalLevel; label: string }[] = [
  { value: 'BB', label: 'BB — Belum Berkembang' },
  { value: 'MB', label: 'MB — Mulai Berkembang' },
  { value: 'BSH', label: 'BSH — Berkembang Sesuai Harapan' },
  { value: 'BSB', label: 'BSB — Berkembang Sangat Baik' },
];

export function ReportEditorModal({
  student,
  classGroup,
  existingReport,
  onClose,
  onSave,
}: ReportEditorModalProps) {
  const [semester, setSemester] = useState<'1' | '2'>(existingReport?.semester || classGroup?.semester || '2');
  const [academicYear, setAcademicYear] = useState(
    existingReport?.academicYear || classGroup?.academicYear || '2025 – 2026'
  );
  const [reportDate, setReportDate] = useState(existingReport?.reportDate || '26 Juni 2026');
  const [heightCm, setHeightCm] = useState(existingReport?.heightCm ?? student.heightCm);
  const [weightKg, setWeightKg] = useState(existingReport?.weightKg ?? student.weightKg);

  const [agamaLevel, setAgamaLevel] = useState<DevelopmentalLevel>(existingReport?.agamaLevel || 'BSH');
  const [agamaNarrative, setAgamaNarrative] = useState(existingReport?.agamaNarrative || '');
  const [agamaSummary, setAgamaSummary] = useState(existingReport?.agamaSummary || '');

  const [jatiDiriLevel, setJatiDiriLevel] = useState<DevelopmentalLevel>(existingReport?.jatiDiriLevel || 'BSH');
  const [jatiDiriNarrative, setJatiDiriNarrative] = useState(existingReport?.jatiDiriNarrative || '');
  const [jatiDiriSummary, setJatiDiriSummary] = useState(existingReport?.jatiDiriSummary || '');

  const [literasiLevel, setLiterasiLevel] = useState<DevelopmentalLevel>(existingReport?.literasiLevel || 'BSH');
  const [literasiNarrative, setLiterasiNarrative] = useState(existingReport?.literasiNarrative || '');
  const [literasiSummary, setLiterasiSummary] = useState(existingReport?.literasiSummary || '');

  const [teacherReflection, setTeacherReflection] = useState(existingReport?.teacherReflection || '');
  const [sickDays, setSickDays] = useState(existingReport?.sickDays ?? 0);
  const [permitDays, setPermitDays] = useState(existingReport?.permitDays ?? 0);
  const [absentDays, setAbsentDays] = useState(existingReport?.absentDays ?? 0);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (targetStatus: ReportStatus, notifyParent: boolean) => {
    setSaving(true);
    try {
      const semWord = semester === '1' ? '1 (Satu)' : '2 (Dua)';
      await onSave(
        {
          schoolName: classGroup?.schoolName || existingReport?.schoolName || SCHOOL_IDENTITY.name,
          className: student.className,
          studentName: student.fullName,
          ageLabel: student.ageLabel,
          semesterLabel: `${semWord} / ${academicYear}`,
          semester,
          academicYear,
          heightCm: Number(heightCm),
          weightKg: Number(weightKg),
          teacherName: classGroup?.teacherName || existingReport?.teacherName || 'Mariani Hustanti, S.E.',
          teacherNuptk: classGroup?.teacherNuptk || existingReport?.teacherNuptk || '-',
          principalName: classGroup?.principalName || existingReport?.principalName || SCHOOL_IDENTITY.principalName,
          principalNuptk: classGroup?.principalNuptk || existingReport?.principalNuptk || SCHOOL_IDENTITY.principalNuptk,
          reportCity: SCHOOL_IDENTITY.city,
          reportDate,
          agamaNarrative,
          agamaSummary,
          agamaLevel,
          jatiDiriNarrative,
          jatiDiriSummary,
          jatiDiriLevel,
          literasiNarrative,
          literasiSummary,
          literasiLevel,
          teacherReflection,
          parentReflection: existingReport?.parentReflection || '',
          parentSignerName: existingReport?.parentSignerName || '',
          sickDays: Number(sickDays),
          permitDays: Number(permitDays),
          absentDays: Number(absentDays),
          status: targetStatus,
        },
        notifyParent
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              Penyusunan Raport Resmi · Kelompok {student.className}
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {student.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup editor raport"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value === '1' ? '1' : '2')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="1">Semester 1</option>
                <option value="2">Semester 2</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Ajaran</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Raport</label>
              <input
                type="text"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tinggi (cm)</label>
              <input
                type="number"
                min={50}
                max={200}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Berat (kg)</label>
              <input
                type="number"
                min={5}
                max={100}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
              />
            </div>
          </div>

          {/* Element 1 */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                01. Nilai Agama dan Budi Pekerti
              </h3>
              <select
                value={agamaLevel}
                onChange={(e) => setAgamaLevel(e.target.value as DevelopmentalLevel)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                {LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={4}
              value={agamaNarrative}
              onChange={(e) => setAgamaNarrative(e.target.value)}
              placeholder="Narasi capaian Nilai Agama dan Budi Pekerti..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <textarea
              rows={2}
              value={agamaSummary}
              onChange={(e) => setAgamaSummary(e.target.value)}
              placeholder="Kesimpulan & motivasi penutup (ditampilkan biru di raport cetak)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          {/* Element 2 */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">02. Jati Diri</h3>
              <select
                value={jatiDiriLevel}
                onChange={(e) => setJatiDiriLevel(e.target.value as DevelopmentalLevel)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                {LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={4}
              value={jatiDiriNarrative}
              onChange={(e) => setJatiDiriNarrative(e.target.value)}
              placeholder="Narasi capaian Jati Diri (emosi, kesepakatan kelas, motorik kasar & halus)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <textarea
              rows={2}
              value={jatiDiriSummary}
              onChange={(e) => setJatiDiriSummary(e.target.value)}
              placeholder="Kesimpulan & motivasi penutup..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          {/* Element 3 */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                03. Dasar-dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni
              </h3>
              <select
                value={literasiLevel}
                onChange={(e) => setLiterasiLevel(e.target.value as DevelopmentalLevel)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                {LEVELS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={4}
              value={literasiNarrative}
              onChange={(e) => setLiterasiNarrative(e.target.value)}
              placeholder="Narasi capaian Literasi, Pramatematika, Eksperimen Sains, Teknologi & Seni..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <textarea
              rows={2}
              value={literasiSummary}
              onChange={(e) => setLiterasiSummary(e.target.value)}
              placeholder="Kesimpulan & motivasi penutup..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          {/* Refleksi Guru & Absensi */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                Refleksi Guru
              </label>
              <textarea
                rows={3}
                value={teacherReflection}
                onChange={(e) => setTeacherReflection(e.target.value)}
                placeholder="Catatan refleksi guru dan harapan di jenjang berikutnya..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Sakit (hari)</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={sickDays}
                  onChange={(e) => setSickDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Izin (hari)</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={permitDays}
                  onChange={(e) => setPermitDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanpa Keterangan</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={absentDays}
                  onChange={(e) => setAbsentDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-3 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit('draft', false)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            Simpan Draf
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit('published', true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Terbitkan & Notifikasi Wali'}
          </button>
        </div>
      </div>
    </div>
  );
}
