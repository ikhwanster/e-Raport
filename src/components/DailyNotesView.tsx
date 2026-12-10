import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Edit3,
  FileText,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  LEARNING_CATEGORY_META,
  LEVEL_META,
  SCHEMA_LIMITS,
  type ClassGroup,
  type DailyLearningNote,
  type DevelopmentalLevel,
  type LearningNoteCategory,
  type Student,
} from '../types/raport';

interface DailyNotesViewProps {
  classes: ClassGroup[];
  students: Student[];
  dailyNotes: DailyLearningNote[];
  selectedStudent?: Student;
  isTeacherMode: boolean;
  isAdmin: boolean;
  assignedClassId?: string;
  onSelectStudent: (studentId: string) => void;
  onSaveNote: (
    student: Student,
    input: {
      observedDate: string;
      semester: '1' | '2';
      category: LearningNoteCategory;
      level: DevelopmentalLevel;
      activityTitle: string;
      observation: string;
    },
    existingNote?: DailyLearningNote
  ) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onOpenReportEditor?: (student: Student) => void;
}

const CATEGORIES: LearningNoteCategory[] = ['agama', 'jati_diri', 'literasi_stem'];
const LEVELS: DevelopmentalLevel[] = ['BB', 'MB', 'BSH', 'BSB'];

export function DailyNotesView({
  classes,
  students,
  dailyNotes,
  selectedStudent,
  isTeacherMode,
  isAdmin,
  assignedClassId,
  onSelectStudent,
  onSaveNote,
  onDeleteNote,
  onOpenReportEditor,
}: DailyNotesViewProps) {
  const [filterClassId, setFilterClassId] = useState<string>(
    !isAdmin && assignedClassId ? assignedClassId : 'all'
  );
  const [filterStudentId, setFilterStudentId] = useState<string>(
    selectedStudent?.id || 'all'
  );
  const [filterCategory, setFilterCategory] = useState<LearningNoteCategory | 'all'>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<DailyLearningNote | undefined>(undefined);
  const [formStudentId, setFormStudentId] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [formSemester, setFormSemester] = useState<'1' | '2'>('2');
  const [formCategory, setFormCategory] = useState<LearningNoteCategory>('agama');
  const [formLevel, setFormLevel] = useState<DevelopmentalLevel>('BSH');
  const [formActivityTitle, setFormActivityTitle] = useState('');
  const [formObservation, setFormObservation] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const availableStudents = useMemo(() => {
    if (filterClassId === 'all') return students;
    return students.filter((s) => s.classId === filterClassId);
  }, [students, filterClassId]);

  const effectiveStudentFilter =
    filterStudentId !== 'all' && availableStudents.some((s) => s.id === filterStudentId)
      ? filterStudentId
      : filterStudentId === 'all'
        ? 'all'
        : availableStudents[0]?.id || 'all';

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dailyNotes
      .filter((note) => {
        if (filterClassId !== 'all' && note.classId !== filterClassId) return false;
        if (effectiveStudentFilter !== 'all' && note.studentId !== effectiveStudentFilter)
          return false;
        if (filterCategory !== 'all' && note.category !== filterCategory) return false;
        if (filterDate && note.observedDate !== filterDate) return false;
        if (q) {
          const hay = `${note.studentName} ${note.activityTitle} ${note.observation} ${note.teacherName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.observedDate.localeCompare(a.observedDate));
  }, [
    dailyNotes,
    filterClassId,
    effectiveStudentFilter,
    filterCategory,
    filterDate,
    searchQuery,
  ]);

  // Scope counts by active class + student (ignoring category filter so KPI cards show all 3 categories)
  const scopedNotesForKpi = useMemo(() => {
    return dailyNotes.filter((note) => {
      if (filterClassId !== 'all' && note.classId !== filterClassId) return false;
      if (effectiveStudentFilter !== 'all' && note.studentId !== effectiveStudentFilter)
        return false;
      return true;
    });
  }, [dailyNotes, filterClassId, effectiveStudentFilter]);

  const countsByCategory = useMemo(() => {
    return {
      total: scopedNotesForKpi.length,
      agama: scopedNotesForKpi.filter((n) => n.category === 'agama').length,
      jati_diri: scopedNotesForKpi.filter((n) => n.category === 'jati_diri').length,
      literasi_stem: scopedNotesForKpi.filter((n) => n.category === 'literasi_stem').length,
    };
  }, [scopedNotesForKpi]);

  const activeStudentForQuickReport = useMemo(() => {
    if (effectiveStudentFilter !== 'all') {
      return students.find((s) => s.id === effectiveStudentFilter);
    }
    return selectedStudent || students[0];
  }, [effectiveStudentFilter, students, selectedStudent]);

  const openCreateModal = (defaultCat?: LearningNoteCategory) => {
    setEditingNote(undefined);
    setFormError(null);
    const targetStu =
      (effectiveStudentFilter !== 'all'
        ? students.find((s) => s.id === effectiveStudentFilter)
        : undefined) ||
      selectedStudent ||
      availableStudents[0] ||
      students[0];
    setFormStudentId(targetStu?.id || '');
    const cls = classes.find((c) => c.id === targetStu?.classId);
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormSemester(cls?.semester || '2');
    setFormCategory(defaultCat || (filterCategory !== 'all' ? filterCategory : 'agama'));
    setFormLevel('BSH');
    setFormActivityTitle('');
    setFormObservation('');
    setModalOpen(true);
  };

  const openEditModal = (note: DailyLearningNote) => {
    setEditingNote(note);
    setFormError(null);
    setFormStudentId(note.studentId);
    setFormDate(note.observedDate);
    setFormSemester(note.semester);
    setFormCategory(note.category);
    setFormLevel(note.level);
    setFormActivityTitle(note.activityTitle);
    setFormObservation(note.observation);
    setModalOpen(true);
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === formStudentId);
    if (!stu) {
      setFormError('Pilih siswa terlebih dahulu.');
      return;
    }
    if (!formActivityTitle.trim() || !formObservation.trim()) {
      setFormError('Judul kegiatan dan uraian pengamatan harian wajib diisi.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onSaveNote(
        stu,
        {
          observedDate: formDate,
          semester: formSemester,
          category: formCategory,
          level: formLevel,
          activityTitle: formActivityTitle,
          observation: formObservation,
        },
        editingNote
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan catatan harian.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Jurnal Observasi Harian Proses Belajar · Acuan Pengisian Raport PAUD
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              {isTeacherMode ? 'Catatan Harian Belajar per Tanggal' : 'Catatan Proses Belajar Ananda'}
            </h2>
          </div>

          {isTeacherMode && (
            <div className="flex flex-wrap items-center gap-2.5">
              {activeStudentForQuickReport && onOpenReportEditor && (
                <button
                  type="button"
                  onClick={() => onOpenReportEditor(activeStudentForQuickReport)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Susun Raport {activeStudentForQuickReport.nickname}
                </button>
              )}
              {students.length > 0 && (
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Observasi Harian
                </button>
              )}
            </div>
          )}
        </div>

        {/* Filter Controls */}
        <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {isTeacherMode && classes.length > 1 && isAdmin && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Kelompok Belajar
                </label>
                <select
                  value={filterClassId}
                  onChange={(e) => {
                    setFilterClassId(e.target.value);
                    setFilterStudentId('all');
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  <option value="all">Semua Kelompok</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelompok {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {isTeacherMode ? 'Peserta Didik' : 'Ananda'}
              </label>
              <select
                value={effectiveStudentFilter}
                onChange={(e) => {
                  setFilterStudentId(e.target.value);
                  if (e.target.value !== 'all') {
                    onSelectStudent(e.target.value);
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="all">Semua Siswa ({availableStudents.length})</option>
                {availableStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Filter Tanggal
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 tabular-nums"
                />
                {filterDate && (
                  <button
                    type="button"
                    onClick={() => setFilterDate('')}
                    aria-label="Hapus filter tanggal"
                    className="p-2 text-slate-400 hover:text-slate-700 rounded-lg border border-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Cari Kegiatan / Catatan
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari doa, motorik, sains..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filterCategory === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Kategori ({countsByCategory.total})
            </button>
            {CATEGORIES.map((cat) => {
              const meta = LEARNING_CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    filterCategory === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {meta.indexLabel}. {meta.shortLabel} ({countsByCategory[cat]})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Category Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Catatan Harian</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {countsByCategory.total}
          </p>
          <p className="text-xs text-slate-500 mt-1">Bukti observasi proses belajar</p>
        </div>
        {CATEGORIES.map((cat) => {
          const meta = LEARNING_CATEGORY_META[cat];
          return (
            <div key={cat} className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">
                {meta.indexLabel}. {meta.shortLabel}
              </p>
              <p
                className="font-mono text-2xl font-bold mt-1 tabular-nums"
                style={{ color: meta.color }}
              >
                {countsByCategory[cat]}
              </p>
              <p className="text-xs text-slate-500 mt-1">Catatan acuan kategori raport</p>
            </div>
          );
        })}
      </div>

      {/* Notes Timeline List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-4 h-4 text-slate-500" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Daftar Catatan Harian ({filteredNotes.length})
            </h3>
          </div>
          {isTeacherMode && students.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="text-xs font-medium text-violet-700 hover:text-violet-900 whitespace-nowrap"
            >
              + Tambah Catatan
            </button>
          )}
        </div>

        {filteredNotes.length === 0 ? (
          <div className="p-10 text-center">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada catatan harian untuk filter ini
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {isTeacherMode
                ? 'Catat hasil pengamatan belajar harian per tanggal dan kategori nilai agar penyusunan narasi raport menjadi jauh lebih akurat.'
                : 'Guru kelas belum menambahkan catatan observasi harian untuk periode ini.'}
            </p>
            {isTeacherMode && students.length > 0 && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat Catatan Harian Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredNotes.map((note) => {
              const catMeta = LEARNING_CATEGORY_META[note.category];
              const lvlMeta = LEVEL_META[note.level];
              return (
                <article key={note.id} className="p-5 sm:px-6 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      {/* Zero-pill metadata strip */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {note.observedDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-900">{note.studentName}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kelompok {note.className}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium" style={{ color: catMeta.color }}>
                          {catMeta.indexLabel}. {catMeta.shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold" style={{ color: lvlMeta.color }}>
                          {lvlMeta.shortLabel} ({lvlMeta.label})
                        </span>
                      </div>

                      <h4 className="font-display text-sm font-semibold text-slate-900">
                        {note.activityTitle}
                      </h4>
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {note.observation}
                      </p>
                      <p className="text-[11px] text-slate-400 pt-0.5">
                        Dicatat oleh {note.teacherName} · Semester {note.semester}
                      </p>
                    </div>

                    {isTeacherMode && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(note)}
                          title="Edit Catatan"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          title="Hapus Catatan"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Note Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitNote}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {editingNote ? 'Edit Catatan Harian Belajar' : 'Catat Observasi Belajar Harian'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catatan ini menjadi acuan guru dan asisten AI saat menyusun narasi raport.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal catatan harian"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Peserta Didik
                </label>
                <select
                  required
                  disabled={Boolean(editingNote)}
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — Kelompok {s.className}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tanggal Belajar
                </label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Semester
                </label>
                <select
                  value={formSemester}
                  onChange={(e) => setFormSemester(e.target.value === '1' ? '1' : '2')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="1">Semester 1 (Satu)</option>
                  <option value="2">Semester 2 (Dua)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Elemen Kurikulum Raport
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as LearningNoteCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {LEARNING_CATEGORY_META[cat].indexLabel}. {LEARNING_CATEGORY_META[cat].shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kategori Capaian Nilai
                </label>
                <select
                  value={formLevel}
                  onChange={(e) => setFormLevel(e.target.value as DevelopmentalLevel)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl} — {LEVEL_META[lvl].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tema / Kegiatan Belajar Hari Ini
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.ACTIVITY_TITLE_MAX}
                  placeholder="Contoh: Praktik wudhu & membaca doa sebelum belajar"
                  value={formActivityTitle}
                  onChange={(e) => setFormActivityTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-600">
                    Catatan Pengamatan Guru
                  </label>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {formObservation.length}/{SCHEMA_LIMITS.OBSERVATION_MAX}
                  </span>
                </div>
                <textarea
                  rows={4}
                  required
                  maxLength={SCHEMA_LIMITS.OBSERVATION_MAX}
                  placeholder="Tuliskan perilaku nyata yang teramati pada anak saat kegiatan berlangsung..."
                  value={formObservation}
                  onChange={(e) => setFormObservation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
              >
                {saving ? 'Menyimpan...' : editingNote ? 'Simpan Perubahan' : 'Simpan Catatan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
