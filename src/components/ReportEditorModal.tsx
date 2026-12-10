import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CopyPlus,
  NotebookPen,
  Save,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  LEARNING_CATEGORY_META,
  LEVEL_META,
  SCHOOL_IDENTITY,
  type ClassGroup,
  type DailyLearningNote,
  type DevelopmentalLevel,
  type LearningNoteCategory,
  type ReportCard,
  type ReportStatus,
  type Student,
} from '../types/raport';
import { mapNotesForAi, requestAiReportComposition } from '../lib/aiReportHelper';

interface ReportEditorModalProps {
  student: Student;
  classGroup?: ClassGroup;
  existingReport?: ReportCard;
  dailyNotes?: DailyLearningNote[];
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

type AiTargetKey = LearningNoteCategory | 'teacher_reflection';

export function ReportEditorModal({
  student,
  classGroup,
  existingReport,
  dailyNotes = [],
  onClose,
  onSave,
}: ReportEditorModalProps) {
  const [semester, setSemester] = useState<'1' | '2'>(
    existingReport?.semester || classGroup?.semester || '2'
  );
  const [academicYear, setAcademicYear] = useState(
    existingReport?.academicYear || classGroup?.academicYear || '2025 – 2026'
  );
  const [reportDate, setReportDate] = useState(existingReport?.reportDate || '26 Juni 2026');
  const [heightCm, setHeightCm] = useState(existingReport?.heightCm ?? student.heightCm);
  const [weightKg, setWeightKg] = useState(existingReport?.weightKg ?? student.weightKg);

  const [agamaLevel, setAgamaLevel] = useState<DevelopmentalLevel>(
    existingReport?.agamaLevel || 'BSH'
  );
  const [agamaNarrative, setAgamaNarrative] = useState(existingReport?.agamaNarrative || '');
  const [agamaSummary, setAgamaSummary] = useState(existingReport?.agamaSummary || '');

  const [jatiDiriLevel, setJatiDiriLevel] = useState<DevelopmentalLevel>(
    existingReport?.jatiDiriLevel || 'BSH'
  );
  const [jatiDiriNarrative, setJatiDiriNarrative] = useState(
    existingReport?.jatiDiriNarrative || ''
  );
  const [jatiDiriSummary, setJatiDiriSummary] = useState(existingReport?.jatiDiriSummary || '');

  const [literasiLevel, setLiterasiLevel] = useState<DevelopmentalLevel>(
    existingReport?.literasiLevel || 'BSH'
  );
  const [literasiNarrative, setLiterasiNarrative] = useState(
    existingReport?.literasiNarrative || ''
  );
  const [literasiSummary, setLiterasiSummary] = useState(existingReport?.literasiSummary || '');

  const [teacherReflection, setTeacherReflection] = useState(
    existingReport?.teacherReflection || ''
  );
  const [sickDays, setSickDays] = useState(existingReport?.sickDays ?? 0);
  const [permitDays, setPermitDays] = useState(existingReport?.permitDays ?? 0);
  const [absentDays, setAbsentDays] = useState(existingReport?.absentDays ?? 0);
  const [saving, setSaving] = useState(false);

  // Reference daily notes drawer state per category
  const [expandedNotes, setExpandedNotes] = useState<Record<LearningNoteCategory, boolean>>({
    agama: true,
    jati_diri: false,
    literasi_stem: false,
  });

  // AI generation state
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const notesByCategory = useMemo(() => {
    const sorted = [...dailyNotes].sort((a, b) => b.observedDate.localeCompare(a.observedDate));
    return {
      agama: sorted.filter((n) => n.category === 'agama'),
      jati_diri: sorted.filter((n) => n.category === 'jati_diri'),
      literasi_stem: sorted.filter((n) => n.category === 'literasi_stem'),
    };
  }, [dailyNotes]);

  const handleCopyNoteToNarrative = (category: LearningNoteCategory, note: DailyLearningNote) => {
    const snippet = `${note.activityTitle}: ${note.observation}`.trim();
    if (category === 'agama') {
      setAgamaNarrative((prev) => (prev.trim() ? `${prev.trim()} ${snippet}` : snippet));
    } else if (category === 'jati_diri') {
      setJatiDiriNarrative((prev) => (prev.trim() ? `${prev.trim()} ${snippet}` : snippet));
    } else {
      setLiterasiNarrative((prev) => (prev.trim() ? `${prev.trim()} ${snippet}` : snippet));
    }
  };

  const handleAiAssist = async (target: AiTargetKey, mode: 'compose' | 'complete') => {
    setAiError(null);

    let level: DevelopmentalLevel = 'BSH';
    let currentNarrative = '';
    let currentSummary = '';
    let relevantNotes: DailyLearningNote[] = [];

    if (target === 'agama') {
      level = agamaLevel;
      currentNarrative = agamaNarrative;
      currentSummary = agamaSummary;
      relevantNotes = notesByCategory.agama;
    } else if (target === 'jati_diri') {
      level = jatiDiriLevel;
      currentNarrative = jatiDiriNarrative;
      currentSummary = jatiDiriSummary;
      relevantNotes = notesByCategory.jati_diri;
    } else if (target === 'literasi_stem') {
      level = literasiLevel;
      currentNarrative = literasiNarrative;
      currentSummary = literasiSummary;
      relevantNotes = notesByCategory.literasi_stem;
    } else {
      level = agamaLevel;
      currentNarrative = teacherReflection;
      relevantNotes = dailyNotes;
    }

    if (mode === 'complete' && !currentNarrative.trim() && !currentSummary.trim()) {
      setAiError(
        'Tulis minimal beberapa kata draf terlebih dahulu sebelum menekan tombol Lengkapi Draf AI.'
      );
      return;
    }

    const busyToken = `${target}:${mode}`;
    setAiBusyKey(busyToken);
    try {
      const semWord = semester === '1' ? '1 (Satu)' : '2 (Dua)';
      const result = await requestAiReportComposition({
        mode,
        category: target,
        level,
        allLevels: {
          agama: agamaLevel,
          jatiDiri: jatiDiriLevel,
          literasiStem: literasiLevel,
        },
        studentName: student.fullName,
        nickname: student.nickname,
        className: student.className,
        ageLabel: student.ageLabel,
        semesterLabel: `${semWord} / ${academicYear}`,
        currentNarrative,
        currentSummary,
        dailyNotes: mapNotesForAi(relevantNotes),
      });

      if (target === 'agama') {
        setAgamaNarrative(result.narrative);
        if (result.summary) setAgamaSummary(result.summary);
      } else if (target === 'jati_diri') {
        setJatiDiriNarrative(result.narrative);
        if (result.summary) setJatiDiriSummary(result.summary);
      } else if (target === 'literasi_stem') {
        setLiterasiNarrative(result.narrative);
        if (result.summary) setLiterasiSummary(result.summary);
      } else {
        setTeacherReflection(result.narrative);
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Gagal memproses kalimat raport dengan AI.'
      );
    } finally {
      setAiBusyKey(null);
    }
  };

  const handleSubmit = async (targetStatus: ReportStatus, notifyParent: boolean) => {
    setSaving(true);
    try {
      const semWord = semester === '1' ? '1 (Satu)' : '2 (Dua)';
      await onSave(
        {
          schoolName:
            classGroup?.schoolName || existingReport?.schoolName || SCHOOL_IDENTITY.name,
          className: student.className,
          studentName: student.fullName,
          ageLabel: student.ageLabel,
          semesterLabel: `${semWord} / ${academicYear}`,
          semester,
          academicYear,
          heightCm: Number(heightCm),
          weightKg: Number(weightKg),
          teacherName:
            classGroup?.teacherName || existingReport?.teacherName || 'Mariani Hustanti, S.E.',
          teacherNuptk: classGroup?.teacherNuptk || existingReport?.teacherNuptk || '-',
          principalName:
            classGroup?.principalName ||
            existingReport?.principalName ||
            SCHOOL_IDENTITY.principalName,
          principalNuptk:
            classGroup?.principalNuptk ||
            existingReport?.principalNuptk ||
            SCHOOL_IDENTITY.principalNuptk,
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

  const renderCategorySection = (opts: {
    category: LearningNoteCategory;
    title: string;
    level: DevelopmentalLevel;
    onLevelChange: (v: DevelopmentalLevel) => void;
    narrative: string;
    onNarrativeChange: (v: string) => void;
    narrativePlaceholder: string;
    summary: string;
    onSummaryChange: (v: string) => void;
    summaryPlaceholder: string;
  }) => {
    const notes = notesByCategory[opts.category];
    const isExpanded = expandedNotes[opts.category];
    const isComposing = aiBusyKey === `${opts.category}:compose`;
    const isCompleting = aiBusyKey === `${opts.category}:complete`;
    const anyAiBusy = aiBusyKey !== null;

    return (
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900">{opts.title}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Kategori nilai ${opts.title}`}
              value={opts.level}
              onChange={(e) => opts.onLevelChange(e.target.value as DevelopmentalLevel)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-900 bg-white"
            >
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={anyAiBusy}
              onClick={() => handleAiAssist(opts.category, 'compose')}
              title={`Merangkai kalimat baru sesuai kategori ${opts.level} dan catatan harian`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 hover:bg-violet-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isComposing ? 'Merangkai...' : 'Rangkai AI'}
            </button>

            <button
              type="button"
              disabled={anyAiBusy || (!opts.narrative.trim() && !opts.summary.trim())}
              onClick={() => handleAiAssist(opts.category, 'complete')}
              title="Melengkapi dan menyempurnakan draf kalimat yang sudah mulai ditulis"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {isCompleting ? 'Melengkapi...' : 'Lengkapi Draf AI'}
            </button>
          </div>
        </div>

        {/* Reference Daily Learning Notes Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() =>
              setExpandedNotes((prev) => ({
                ...prev,
                [opts.category]: !prev[opts.category],
              }))
            }
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-700 hover:bg-slate-100/70 rounded-lg transition-colors"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <NotebookPen className="w-3.5 h-3.5 text-slate-500" />
              Acuan Catatan Harian Belajar ({notes.length})
              {notes.length > 0 && (
                <span className="text-slate-400 font-normal">
                  · {LEARNING_CATEGORY_META[opts.category].shortLabel}
                </span>
              )}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {isExpanded && (
            <div className="px-3.5 pb-3 pt-1 border-t border-slate-200/80 space-y-2">
              {notes.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">
                  Belum ada catatan harian untuk kategori ini. Anda tetap dapat menekan{' '}
                  <strong className="text-slate-700">Rangkai AI</strong> agar asisten menyusun
                  kalimat sesuai kategori nilai <strong className="text-slate-700">{opts.level}</strong>.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="bg-white border border-slate-200 rounded-md px-3 py-2 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-700 tabular-nums">
                            {n.observedDate}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className="font-mono font-semibold"
                            style={{ color: LEVEL_META[n.level].color }}
                          >
                            {n.level}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-800">{n.activityTitle}</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{n.observation}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyNoteToNarrative(opts.category, n)}
                        title="Tambahkan isi catatan ini ke kolom narasi"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-50 rounded whitespace-nowrap shrink-0"
                      >
                        <CopyPlus className="w-3 h-3" />
                        Salin
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <textarea
          rows={4}
          value={opts.narrative}
          onChange={(e) => opts.onNarrativeChange(e.target.value)}
          placeholder={opts.narrativePlaceholder}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
        <textarea
          rows={2}
          value={opts.summary}
          onChange={(e) => opts.onSummaryChange(e.target.value)}
          placeholder={opts.summaryPlaceholder}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              Penyusunan Raport Resmi · Kelompok {student.className} · {dailyNotes.length} Catatan
              Harian Tersedia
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
          {aiError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-700">
              <span>{aiError}</span>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="font-semibold hover:text-rose-900 whitespace-nowrap"
              >
                Tutup
              </button>
            </div>
          )}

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
          {renderCategorySection({
            category: 'agama',
            title: '01. Nilai Agama dan Budi Pekerti',
            level: agamaLevel,
            onLevelChange: setAgamaLevel,
            narrative: agamaNarrative,
            onNarrativeChange: setAgamaNarrative,
            narrativePlaceholder: 'Narasi capaian Nilai Agama dan Budi Pekerti...',
            summary: agamaSummary,
            onSummaryChange: setAgamaSummary,
            summaryPlaceholder:
              'Kesimpulan & motivasi penutup (ditampilkan biru di raport cetak)...',
          })}

          {/* Element 2 */}
          {renderCategorySection({
            category: 'jati_diri',
            title: '02. Jati Diri',
            level: jatiDiriLevel,
            onLevelChange: setJatiDiriLevel,
            narrative: jatiDiriNarrative,
            onNarrativeChange: setJatiDiriNarrative,
            narrativePlaceholder:
              'Narasi capaian Jati Diri (emosi, kesepakatan kelas, motorik kasar & halus)...',
            summary: jatiDiriSummary,
            onSummaryChange: setJatiDiriSummary,
            summaryPlaceholder: 'Kesimpulan & motivasi penutup...',
          })}

          {/* Element 3 */}
          {renderCategorySection({
            category: 'literasi_stem',
            title:
              '03. Dasar-dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni',
            level: literasiLevel,
            onLevelChange: setLiterasiLevel,
            narrative: literasiNarrative,
            onNarrativeChange: setLiterasiNarrative,
            narrativePlaceholder:
              'Narasi capaian Literasi, Pramatematika, Eksperimen Sains, Teknologi & Seni...',
            summary: literasiSummary,
            onSummaryChange: setLiterasiSummary,
            summaryPlaceholder: 'Kesimpulan & motivasi penutup...',
          })}

          {/* Refleksi Guru & Absensi */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Refleksi Guru
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={aiBusyKey !== null}
                    onClick={() => handleAiAssist('teacher_reflection', 'compose')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-700 bg-violet-50 border border-violet-200 hover:bg-violet-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBusyKey === 'teacher_reflection:compose'
                      ? 'Merangkai...'
                      : 'Rangkai Refleksi AI'}
                  </button>
                  <button
                    type="button"
                    disabled={aiBusyKey !== null || !teacherReflection.trim()}
                    onClick={() => handleAiAssist('teacher_reflection', 'complete')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    {aiBusyKey === 'teacher_reflection:complete'
                      ? 'Melengkapi...'
                      : 'Lengkapi Draf AI'}
                  </button>
                </div>
              </div>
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
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Sakit (hari)
                </label>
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
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Izin (hari)
                </label>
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
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tanpa Keterangan
                </label>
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
