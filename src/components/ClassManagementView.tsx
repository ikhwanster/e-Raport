import { useState } from 'react';
import {
  Plus,
  Users,
  Edit3,
  Trash2,
  TrendingUp,
  FileText,
  Download,
  UserPlus,
  KeyRound,
  Check,
} from 'lucide-react';
import {
  LEVEL_META,
  SCHOOL_IDENTITY,
  scoreToLevel,
  type AssessmentPoint,
  type ClassGroup,
  type ReportCard,
  type Student,
  type TeacherInvite,
} from '../types/raport';
import { exportClassSummaryPdf } from '../lib/raportPdf';

interface ClassManagementViewProps {
  classes: ClassGroup[];
  students: Student[];
  assessments: AssessmentPoint[];
  reports: ReportCard[];
  isAdmin: boolean;
  teacherInvites: TeacherInvite[];
  onSaveClass: (
    data: Omit<ClassGroup, 'id' | 'teacherUid' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteClass: (classId: string) => Promise<void>;
  onSaveStudent: (
    data: Omit<Student, 'id' | 'teacherUid' | 'parentUid' | 'createdAt' | 'updatedAt'>,
    existingStudent?: Student
  ) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
  onOpenAddAssessment: (student: Student) => void;
  onSelectStudentProgress: (student: Student) => void;
  onOpenStudentReport: (student: Student) => void;
  onCreateTeacherInvite: (input: { email: string; name: string; nuptk: string }) => Promise<string>;
}

export function ClassManagementView({
  classes,
  students,
  assessments,
  reports,
  isAdmin,
  teacherInvites,
  onSaveClass,
  onDeleteClass,
  onSaveStudent,
  onDeleteStudent,
  onOpenAddAssessment,
  onSelectStudentProgress,
  onOpenStudentReport,
  onCreateTeacherInvite,
}: ClassManagementViewProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');

  // Class modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassGroup | undefined>(undefined);
  const [clsName, setClsName] = useState('');
  const [clsYear, setClsYear] = useState('2025 – 2026');
  const [clsSemester, setClsSemester] = useState<'1' | '2'>('2');
  const [clsTeacherName, setClsTeacherName] = useState('Mariani Hustanti, S.E.');
  const [clsTeacherNuptk, setClsTeacherNuptk] = useState('-');
  const [clsPrincipalName, setClsPrincipalName] = useState<string>(SCHOOL_IDENTITY.principalName);
  const [clsPrincipalNuptk, setClsPrincipalNuptk] = useState<string>(SCHOOL_IDENTITY.principalNuptk);

  // Student modal state
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | undefined>(undefined);
  const [stuClassId, setStuClassId] = useState('');
  const [stuFullName, setStuFullName] = useState('');
  const [stuNickname, setStuNickname] = useState('');
  const [stuAgeLabel, setStuAgeLabel] = useState('4 – 5 tahun');
  const [stuHeight, setStuHeight] = useState(115);
  const [stuWeight, setStuWeight] = useState(22);
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');

  // Teacher Invite state (Admin)
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invNuptk, setInvNuptk] = useState('');
  const [createdCode, setCreatedCode] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const activeClassId = classes.some((c) => c.id === selectedClassId) ? selectedClassId : classes[0]?.id || '';
  const activeClass = classes.find((c) => c.id === activeClassId);

  const filteredStudents = students.filter((s) => {
    const matchClass = !activeClassId || s.classId === activeClassId;
    const matchQuery =
      !searchQuery.trim() ||
      s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.parentEmail.toLowerCase().includes(searchQuery.toLowerCase());
    return matchClass && matchQuery;
  });

  const openNewClass = () => {
    setEditingClass(undefined);
    setClsName('');
    setClsYear('2025 – 2026');
    setClsSemester('2');
    setClsTeacherName('Mariani Hustanti, S.E.');
    setClsTeacherNuptk('-');
    setClsPrincipalName(SCHOOL_IDENTITY.principalName);
    setClsPrincipalNuptk(SCHOOL_IDENTITY.principalNuptk);
    setClassModalOpen(true);
  };

  const openEditClass = (cg: ClassGroup) => {
    setEditingClass(cg);
    setClsName(cg.name);
    setClsYear(cg.academicYear);
    setClsSemester(cg.semester);
    setClsTeacherName(cg.teacherName);
    setClsTeacherNuptk(cg.teacherNuptk);
    setClsPrincipalName(cg.principalName);
    setClsPrincipalNuptk(cg.principalNuptk);
    setClassModalOpen(true);
  };

  const handleSaveClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSaveClass(
        {
          name: clsName,
          schoolName: SCHOOL_IDENTITY.name,
          academicYear: clsYear,
          semester: clsSemester,
          teacherName: clsTeacherName,
          teacherNuptk: clsTeacherNuptk,
          principalName: clsPrincipalName,
          principalNuptk: clsPrincipalNuptk,
        },
        editingClass?.id
      );
      setClassModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openNewStudent = () => {
    setEditingStudent(undefined);
    setStuClassId(activeClassId || classes[0]?.id || '');
    setStuFullName('');
    setStuNickname('');
    setStuAgeLabel('4 – 5 tahun');
    setStuHeight(115);
    setStuWeight(22);
    setStuParentName('');
    setStuParentEmail('');
    setStudentModalOpen(true);
  };

  const openEditStudent = (stu: Student) => {
    setEditingStudent(stu);
    setStuClassId(stu.classId);
    setStuFullName(stu.fullName);
    setStuNickname(stu.nickname);
    setStuAgeLabel(stu.ageLabel);
    setStuHeight(stu.heightCm);
    setStuWeight(stu.weightKg);
    setStuParentName(stu.parentName);
    setStuParentEmail(stu.parentEmail);
    setStudentModalOpen(true);
  };

  const handleSaveStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = classes.find((c) => c.id === stuClassId) || activeClass;
    if (!targetCls) return;
    setSubmitting(true);
    try {
      await onSaveStudent(
        {
          classId: targetCls.id,
          className: targetCls.name,
          fullName: stuFullName,
          nickname: stuNickname || stuFullName.split(' ')[0],
          ageLabel: stuAgeLabel,
          heightCm: Number(stuHeight),
          weightKg: Number(stuWeight),
          parentName: stuParentName || `Orang Tua ${stuNickname || stuFullName}`,
          parentEmail: stuParentEmail,
        },
        editingStudent
      );
      setStudentModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const code = await onCreateTeacherInvite({
        email: invEmail,
        name: invName,
        nuptk: invNuptk,
      });
      setCreatedCode(code);
      setInvEmail('');
      setInvName('');
      setInvNuptk('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Class Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Manajemen Kelas & Peserta Didik</p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Kelompok Belajar BKB PAUD Pelangi Bangsa
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setCreatedCode('');
                  setInviteOpen((v) => !v);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Akses Guru Baru
              </button>
            )}
            <button
              type="button"
              onClick={openNewClass}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Kelompok
            </button>
            {classes.length > 0 && (
              <button
                type="button"
                onClick={openNewStudent}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Siswa
              </button>
            )}
          </div>
        </div>

        {/* Admin Teacher Invite Panel */}
        {isAdmin && inviteOpen && (
          <div className="mt-5 pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Undang Guru Kelas (Aktivasi via Email Google)
            </h3>
            <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Nama Guru (mis. Mariani Hustanti, S.E.)"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email Google Guru"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="NUPTK (opsional)"
                value={invNuptk}
                onChange={(e) => setInvNuptk(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Buat Kode Aktivasi
              </button>
            </form>
            {createdCode && (
              <p className="mt-3 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                Kode aktivasi guru dibuat: <span className="font-mono font-bold">{createdCode}</span> (Guru cukup login menggunakan email Google tersebut).
              </p>
            )}
            {teacherInvites.length > 0 && (
              <div className="mt-3 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                {teacherInvites.map((inv) => (
                  <span key={inv.code} className="font-mono">
                    {inv.name} ({inv.email}) · {inv.code} · {inv.used ? 'Aktif' : 'Menunggu Login'}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Class Tabs */}
        {classes.length > 0 && (
          <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {classes.map((cg) => (
                <button
                  key={cg.id}
                  type="button"
                  onClick={() => setSelectedClassId(cg.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    cg.id === activeClassId
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kelompok {cg.name}
                </button>
              ))}
            </div>

            {activeClass && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  Wali Kelas: <strong className="text-slate-900">{activeClass.teacherName}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Sem {activeClass.semester} / {activeClass.academicYear}
                </span>
                <button
                  type="button"
                  onClick={() => openEditClass(activeClass)}
                  className="text-violet-700 hover:text-violet-900 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => exportClassSummaryPdf(activeClass, filteredStudents, assessments)}
                  className="text-emerald-700 hover:text-emerald-900 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Rekap PDF
                </button>
                {filteredStudents.length === 0 && (
                  <button
                    type="button"
                    onClick={() => onDeleteClass(activeClass.id)}
                    className="text-rose-600 hover:text-rose-800 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Kelompok
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Daftar Peserta Didik ({filteredStudents.length})
            </h3>
          </div>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa atau email wali..."
            className="w-full sm:w-64 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
          />
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500 mb-4">
              {classes.length === 0
                ? 'Belum ada kelompok belajar. Tambahkan kelompok belajar pertama Anda terlebih dahulu.'
                : 'Belum ada peserta didik pada kelompok ini.'}
            </p>
            <button
              type="button"
              onClick={classes.length === 0 ? openNewClass : openNewStudent}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {classes.length === 0 ? 'Buat Kelompok Belajar' : 'Tambah Siswa Pertama'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Nama Lengkap & Usia</th>
                  <th className="py-3 px-4">TB / BB</th>
                  <th className="py-3 px-4">Wali Murid Tertaut</th>
                  <th className="py-3 px-4">Capaian Terakhir</th>
                  <th className="py-3 px-4">Status Raport</th>
                  <th className="py-3 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((stu) => {
                  const stuAssessments = assessments
                    .filter((a) => a.studentId === stu.id)
                    .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate));
                  const latest = stuAssessments[0];
                  const avg = latest
                    ? (latest.agamaScore + latest.jatiDiriScore + latest.literasiStemScore) / 3
                    : 0;
                  const stuReport = reports.find((r) => r.studentId === stu.id);

                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-slate-900">{stu.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {stu.nickname} · {stu.ageLabel}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {stu.heightCm} cm / {stu.weightKg} kg
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-800 font-medium text-xs">{stu.parentName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {stu.parentEmail || 'Belum ditautkan'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {latest ? (
                          <div>
                            <span
                              className="text-xs font-semibold"
                              style={{ color: LEVEL_META[scoreToLevel(avg)].color }}
                            >
                              {LEVEL_META[scoreToLevel(avg)].shortLabel} ({avg.toFixed(1)})
                            </span>
                            <p className="text-xs text-slate-500">{latest.periodLabel}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Belum dinilai</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        {stuReport ? (
                          <span
                            className={`font-medium ${
                              stuReport.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {stuReport.status === 'published' ? 'Terbit' : 'Draf'} (Sem {stuReport.semester})
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum disusun</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAddAssessment(stu)}
                            title="Catat Nilai Baru"
                            className="px-2.5 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-50 rounded-md transition-colors whitespace-nowrap"
                          >
                            + Nilai
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectStudentProgress(stu)}
                            title="Lihat Grafik Perkembangan"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <TrendingUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenStudentReport(stu)}
                            title="Buka & Kelola Raport"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditStudent(stu)}
                            title="Edit Data Siswa"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudent(stu.id)}
                            title="Hapus Siswa"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Kelompok */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClassSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingClass ? 'Ubah Data Kelompok Belajar' : 'Tambah Kelompok Belajar Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kelompok</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bulan / Bintang"
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Semester Aktif</label>
                <select
                  value={clsSemester}
                  onChange={(e) => setClsSemester(e.target.value === '1' ? '1' : '2')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="1">1 (Satu)</option>
                  <option value="2">2 (Dua)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Ajaran</label>
                <input
                  type="text"
                  required
                  value={clsYear}
                  onChange={(e) => setClsYear(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Guru Kelas</label>
                <input
                  type="text"
                  required
                  value={clsTeacherName}
                  onChange={(e) => setClsTeacherName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NUPTK Guru</label>
                <input
                  type="text"
                  value={clsTeacherNuptk}
                  onChange={(e) => setClsTeacherNuptk(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kepala Sekolah</label>
                <input
                  type="text"
                  required
                  value={clsPrincipalName}
                  onChange={(e) => setClsPrincipalName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Kelompok'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah / Edit Siswa */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStudentSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingStudent ? 'Ubah Data Peserta Didik' : 'Tambah Peserta Didik Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Kelompok Belajar</label>
                <select
                  value={stuClassId}
                  onChange={(e) => setStuClassId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelompok {c.name} ({c.academicYear})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap Siswa</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Yumna Hadika Afra"
                  value={stuFullName}
                  onChange={(e) => setStuFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Panggilan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Yumna"
                  value={stuNickname}
                  onChange={(e) => setStuNickname(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Usia</label>
                <input
                  type="text"
                  required
                  value={stuAgeLabel}
                  onChange={(e) => setStuAgeLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tinggi (cm)</label>
                  <input
                    type="number"
                    min={50}
                    max={200}
                    value={stuHeight}
                    onChange={(e) => setStuHeight(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Berat (kg)</label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    value={stuWeight}
                    onChange={(e) => setStuWeight(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Orang Tua / Wali</label>
                <input
                  type="text"
                  required
                  placeholder="Nama Wali Murid"
                  value={stuParentName}
                  onChange={(e) => setStuParentName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email Google Orang Tua (untuk akses portal)
                </label>
                <input
                  type="email"
                  placeholder="wali.siswa@gmail.com"
                  value={stuParentEmail}
                  onChange={(e) => setStuParentEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Data Siswa'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
