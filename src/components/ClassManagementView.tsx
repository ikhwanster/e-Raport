import { useMemo, useState } from 'react';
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
  Layers,
  NotebookPen,
} from 'lucide-react';
import {
  CLASS_LEVELS,
  LEVEL_META,
  MAX_TEACHERS_PER_GROUP,
  SCHOOL_IDENTITY,
  scoreToLevel,
  type AssessmentPoint,
  type ClassGroup,
  type ReportCard,
  type Student,
  type TeacherInvite,
  type TeacherProfile,
} from '../types/raport';
import { exportClassSummaryPdf } from '../lib/raportPdf';

interface ClassManagementViewProps {
  classes: ClassGroup[];
  students: Student[];
  assessments: AssessmentPoint[];
  reports: ReportCard[];
  isAdmin: boolean;
  assignedClassId?: string;
  teachers: TeacherProfile[];
  teacherInvites: TeacherInvite[];
  onEnsureThreeGroups: () => Promise<void>;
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
  onOpenStudentNotes?: (student: Student) => void;
  onSelectStudentProgress: (student: Student) => void;
  onOpenStudentReport: (student: Student) => void;
  onCreateTeacherInvite: (input: {
    email: string;
    name: string;
    nuptk: string;
    assignedClassId: string;
    assignedClassName: string;
  }) => Promise<string>;
  onReassignTeacher?: (
    teacherUid: string,
    assignedClassId: string,
    assignedClassName: string
  ) => Promise<void>;
}

function getLevelMetaForClass(cg: ClassGroup) {
  const preset = CLASS_LEVELS.find(
    (l) => l.id === cg.id || l.name.toLowerCase() === cg.name.trim().toLowerCase()
  );
  if (preset) return preset;
  const order = cg.levelOrder ?? 1;
  return {
    id: cg.id,
    name: cg.name,
    levelOrder: order,
    levelLabel: `Level ${order}`,
    defaultAgeLabel: '4 – 5 tahun',
    description: 'Kelompok belajar BKB PAUD Pelangi Bangsa.',
  };
}

export function ClassManagementView({
  classes,
  students,
  assessments,
  reports,
  isAdmin,
  assignedClassId,
  teachers,
  teacherInvites,
  onEnsureThreeGroups,
  onSaveClass,
  onDeleteClass,
  onSaveStudent,
  onDeleteStudent,
  onOpenAddAssessment,
  onOpenStudentNotes,
  onSelectStudentProgress,
  onOpenStudentReport,
  onCreateTeacherInvite,
  onReassignTeacher,
}: ClassManagementViewProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    assignedClassId || classes[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Class modal state (supports up to 3 teachers per group)
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassGroup | undefined>(undefined);
  const [clsName, setClsName] = useState('');
  const [clsLevelOrder, setClsLevelOrder] = useState<number>(1);
  const [clsYear, setClsYear] = useState('2025 – 2026');
  const [clsSemester, setClsSemester] = useState<'1' | '2'>('2');
  const [clsTeacherNames, setClsTeacherNames] = useState<string[]>(['', '', '']);
  const [clsTeacherEmails, setClsTeacherEmails] = useState<string[]>(['', '', '']);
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
  const [ageManuallyEdited, setAgeManuallyEdited] = useState(false);
  const [stuHeight, setStuHeight] = useState(115);
  const [stuWeight, setStuWeight] = useState(22);
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');

  // Teacher Invite state (Admin)
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invNuptk, setInvNuptk] = useState('');
  const [invClassId, setInvClassId] = useState('');
  const [createdCode, setCreatedCode] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [ensuringGroups, setEnsuringGroups] = useState(false);

  const missingLevelPresets = useMemo(() => {
    return CLASS_LEVELS.filter(
      (preset) =>
        !classes.some(
          (c) => c.id === preset.id || c.name.trim().toLowerCase() === preset.name.toLowerCase()
        )
    );
  }, [classes]);

  const activeClassId = classes.some((c) => c.id === selectedClassId)
    ? selectedClassId
    : classes[0]?.id || '';
  const activeClass = classes.find((c) => c.id === activeClassId);
  const activeLevelMeta = activeClass ? getLevelMetaForClass(activeClass) : undefined;

  // Compute occupied teacher count (active + pending invites) per group
  const getGroupTeacherOccupancy = (classId: string) => {
    const activeTeachers = teachers.filter((t) => t.assignedClassId === classId);
    const pendingInvites = teacherInvites.filter(
      (inv) => !inv.used && inv.assignedClassId === classId
    );
    return {
      activeTeachers,
      pendingInvites,
      totalAssignedAccounts: activeTeachers.length + pendingInvites.length,
    };
  };

  // Build 3-slot display roster for the selected group
  const activeClassRoster = useMemo(() => {
    if (!activeClass) return [];
    const activeTeachers = teachers.filter((t) => t.assignedClassId === activeClass.id);
    const pendingInvites = teacherInvites.filter(
      (inv) => !inv.used && inv.assignedClassId === activeClass.id
    );
    const configuredNames =
      activeClass.teacherNames && activeClass.teacherNames.length > 0
        ? activeClass.teacherNames
        : [activeClass.teacherName];
    const configuredEmails = activeClass.teacherEmails || [];

    const slots: {
      slotNumber: number;
      name: string;
      subtitle: string;
      statusLabel: string;
      teacherUid?: string;
    }[] = [];

    for (const t of activeTeachers) {
      if (slots.length >= MAX_TEACHERS_PER_GROUP) break;
      slots.push({
        slotNumber: slots.length + 1,
        name: t.name,
        subtitle: t.nuptk && t.nuptk !== '-' ? `NUPTK ${t.nuptk}` : t.roleTitle,
        statusLabel: 'Akun Aktif',
        teacherUid: t.uid,
      });
    }

    for (const inv of pendingInvites) {
      if (slots.length >= MAX_TEACHERS_PER_GROUP) break;
      slots.push({
        slotNumber: slots.length + 1,
        name: inv.name,
        subtitle: inv.email,
        statusLabel: 'Undangan Aktif',
      });
    }

    for (let i = 0; i < configuredNames.length && slots.length < MAX_TEACHERS_PER_GROUP; i++) {
      const cfgName = configuredNames[i]?.trim();
      if (!cfgName) continue;
      const alreadyListed = slots.some(
        (s) => s.name.trim().toLowerCase() === cfgName.toLowerCase()
      );
      if (alreadyListed) continue;
      slots.push({
        slotNumber: slots.length + 1,
        name: cfgName,
        subtitle: configuredEmails[i] || (i === 0 ? 'Wali Kelas Utama' : 'Guru Pendamping'),
        statusLabel: 'Terdaftar di Kelompok',
      });
    }

    while (slots.length < MAX_TEACHERS_PER_GROUP) {
      const num = slots.length + 1;
      slots.push({
        slotNumber: num,
        name: `Slot Guru ${num} (Belum Diisi)`,
        subtitle: isAdmin ? 'Undang guru melalui Akses Guru Baru atau Ubah Kelompok' : 'Menunggu penempatan guru',
        statusLabel: 'Kosong',
      });
    }

    return slots;
  }, [activeClass, teachers, teacherInvites, isAdmin]);

  const filteredStudents = students.filter((s) => {
    const matchClass = !activeClassId || s.classId === activeClassId;
    const matchQuery =
      !searchQuery.trim() ||
      s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.parentEmail.toLowerCase().includes(searchQuery.toLowerCase());
    return matchClass && matchQuery;
  });

  const handleEnsureGroups = async () => {
    setEnsuringGroups(true);
    try {
      await onEnsureThreeGroups();
    } finally {
      setEnsuringGroups(false);
    }
  };

  const openNewClass = () => {
    setEditingClass(undefined);
    const nextMissing = missingLevelPresets[0];
    setClsName(nextMissing?.name || '');
    setClsLevelOrder(nextMissing?.levelOrder || classes.length + 1);
    setClsYear('2025 – 2026');
    setClsSemester('2');
    setClsTeacherNames(['', '', '']);
    setClsTeacherEmails(['', '', '']);
    setClsTeacherNuptk('-');
    setClsPrincipalName(SCHOOL_IDENTITY.principalName);
    setClsPrincipalNuptk(SCHOOL_IDENTITY.principalNuptk);
    setClassModalOpen(true);
  };

  const openEditClass = (cg: ClassGroup) => {
    setEditingClass(cg);
    setClsName(cg.name);
    setClsLevelOrder(getLevelMetaForClass(cg).levelOrder);
    setClsYear(cg.academicYear);
    setClsSemester(cg.semester);
    const existingNames =
      cg.teacherNames && cg.teacherNames.length > 0 ? cg.teacherNames : [cg.teacherName];
    const existingEmails = cg.teacherEmails || [];
    setClsTeacherNames([
      existingNames[0] || '',
      existingNames[1] || '',
      existingNames[2] || '',
    ]);
    setClsTeacherEmails([
      existingEmails[0] || '',
      existingEmails[1] || '',
      existingEmails[2] || '',
    ]);
    setClsTeacherNuptk(cg.teacherNuptk);
    setClsPrincipalName(cg.principalName);
    setClsPrincipalNuptk(cg.principalNuptk);
    setClassModalOpen(true);
  };

  const handleSaveClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const cleanedNames = clsTeacherNames
        .map((n) => n.trim())
        .filter(Boolean)
        .slice(0, MAX_TEACHERS_PER_GROUP);
      const cleanedEmails = clsTeacherEmails
        .map((em) => em.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, MAX_TEACHERS_PER_GROUP);
      const primaryName = cleanedNames[0] || `Guru 1 Kelompok ${clsName || 'PAUD'}`;

      await onSaveClass(
        {
          name: clsName,
          levelOrder: clsLevelOrder,
          schoolName: SCHOOL_IDENTITY.name,
          academicYear: clsYear,
          semester: clsSemester,
          teacherName: primaryName,
          teacherNuptk: clsTeacherNuptk,
          teacherNames: cleanedNames.length > 0 ? cleanedNames : [primaryName],
          teacherEmails: cleanedEmails,
          teacherUids: editingClass?.teacherUids || [],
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
    const defaultClass =
      (!isAdmin && assignedClassId ? classes.find((c) => c.id === assignedClassId) : undefined) ||
      activeClass ||
      classes[0];
    setStuClassId(defaultClass?.id || '');
    setStuFullName('');
    setStuNickname('');
    setStuAgeLabel(defaultClass ? getLevelMetaForClass(defaultClass).defaultAgeLabel : '4 – 5 tahun');
    setAgeManuallyEdited(false);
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
    setAgeManuallyEdited(true);
    setStuHeight(stu.heightCm);
    setStuWeight(stu.weightKg);
    setStuParentName(stu.parentName);
    setStuParentEmail(stu.parentEmail);
    setStudentModalOpen(true);
  };

  const handleStudentClassChange = (newClassId: string) => {
    setStuClassId(newClassId);
    if (!editingStudent && !ageManuallyEdited) {
      const target = classes.find((c) => c.id === newClassId);
      if (target) {
        setStuAgeLabel(getLevelMetaForClass(target).defaultAgeLabel);
      }
    }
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

  const openInvitePanel = () => {
    setCreatedCode('');
    setInviteError(null);
    if (!invClassId || !classes.some((c) => c.id === invClassId)) {
      const firstAvailable = classes.find(
        (c) => getGroupTeacherOccupancy(c.id).totalAssignedAccounts < MAX_TEACHERS_PER_GROUP
      );
      setInvClassId(firstAvailable?.id || classes[0]?.id || '');
    }
    setInviteOpen((v) => !v);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    const targetCls = classes.find((c) => c.id === invClassId);
    if (!targetCls) {
      setInviteError('Pilih kelompok level tujuan penempatan guru terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const code = await onCreateTeacherInvite({
        email: invEmail,
        name: invName,
        nuptk: invNuptk,
        assignedClassId: targetCls.id,
        assignedClassName: targetCls.name,
      });
      setCreatedCode(code);
      setInvEmail('');
      setInvName('');
      setInvNuptk('');
    } catch (error) {
      setInviteError(
        error instanceof Error ? error.message : 'Gagal membuat kode aktivasi guru.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const studentClassOptions = isAdmin
    ? classes
    : editingStudent
      ? classes
      : assignedClassId
        ? classes.filter((c) => c.id === assignedClassId)
        : classes;

  return (
    <div className="space-y-6">
      {/* Header & Class Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Manajemen Kelompok Berjenjang (Level 1–3) & Peserta Didik
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Kelompok Belajar BKB PAUD Pelangi Bangsa
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {missingLevelPresets.length > 0 && (
              <button
                type="button"
                disabled={ensuringGroups}
                onClick={handleEnsureGroups}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5" />
                {ensuringGroups
                  ? 'Melengkapi Kelompok...'
                  : `Lengkapi ${missingLevelPresets.map((p) => p.name).join(' & ')}`}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={openInvitePanel}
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Undang Guru Kelas & Pilih Penempatan Level (Maks. 3 Guru per Kelompok)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setiap kelompok terdiri dari maksimal 3 guru pengampu. Pilih kelompok level dari terendah (Bintang) hingga tertinggi (Matahari).
                </p>
              </div>
            </div>

            {classes.length === 0 ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Buat 3 kelompok berjenjang terlebih dahulu sebelum mengundang guru baru.
                </p>
                <button
                  type="button"
                  disabled={ensuringGroups}
                  onClick={handleEnsureGroups}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
                >
                  {ensuringGroups ? 'Membuat Kelompok...' : 'Buat Kelompok Bintang, Bulan & Matahari'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <select
                  required
                  aria-label="Penempatan Level Kelompok"
                  value={invClassId}
                  onChange={(e) => setInvClassId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white text-slate-900"
                >
                  <option value="" disabled>
                    Pilih Level Kelompok...
                  </option>
                  {classes.map((c) => {
                    const meta = getLevelMetaForClass(c);
                    const occ = getGroupTeacherOccupancy(c.id);
                    const isFull = occ.totalAssignedAccounts >= MAX_TEACHERS_PER_GROUP;
                    return (
                      <option key={c.id} value={c.id} disabled={isFull}>
                        Lv.{meta.levelOrder} {c.name} ({occ.totalAssignedAccounts}/{MAX_TEACHERS_PER_GROUP} guru{isFull ? ' · Penuh' : ''})
                      </option>
                    );
                  })}
                </select>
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
                  {submitting ? 'Memproses...' : 'Buat Kode Aktivasi'}
                </button>
              </form>
            )}

            {inviteError && (
              <p className="mt-3 text-xs font-medium text-rose-600">{inviteError}</p>
            )}

            {createdCode && (
              <p className="mt-3 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                Guru disetujui & kode aktivasi dibuat: <span className="font-mono font-bold">{createdCode}</span>. Kartu QR aktif otomatis tersedia pada menu <strong>Akses & QR Login</strong> untuk login di browser guru.
              </p>
            )}

            {teacherInvites.length > 0 && (
              <div className="mt-3 space-y-1 text-xs text-slate-600">
                <p className="font-medium text-slate-700">Riwayat Undangan & Penempatan Guru:</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                  {teacherInvites.map((inv) => (
                    <span key={inv.code} className="font-mono">
                      {inv.name} ({inv.email}) · Kelompok {inv.assignedClassName || '-'} · {inv.code} ·{' '}
                      {inv.used ? 'Aktif' : 'Menunggu Login'}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Ordered Level Group Tabs: Level 1 Bintang -> Level 2 Bulan -> Level 3 Matahari */}
        {classes.length > 0 && (
          <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {classes.map((cg) => {
                  const meta = getLevelMetaForClass(cg);
                  return (
                    <button
                      key={cg.id}
                      type="button"
                      onClick={() => setSelectedClassId(cg.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        cg.id === activeClassId
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Lv.{meta.levelOrder} · Kelompok {cg.name}
                    </button>
                  );
                })}
              </div>

              {activeClass && activeLevelMeta && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="font-medium text-violet-700">{activeLevelMeta.levelLabel}</span>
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
                    Ubah & Atur 3 Guru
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

            {/* 3-Teacher Team Roster for Active Group */}
            {activeClass && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Tim Guru Kelompok {activeClass.name} (Maks. {MAX_TEACHERS_PER_GROUP} Guru)
                    </p>
                    <p className="text-xs text-slate-500">
                      {activeLevelMeta?.description} · Rentang usia anjuran: {activeLevelMeta?.defaultAgeLabel}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {getGroupTeacherOccupancy(activeClass.id).totalAssignedAccounts}/{MAX_TEACHERS_PER_GROUP} akun guru terhubung
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activeClassRoster.map((slot) => (
                    <div
                      key={slot.slotNumber}
                      className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                          Guru {slot.slotNumber}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            slot.statusLabel === 'Akun Aktif'
                              ? 'text-emerald-700'
                              : slot.statusLabel === 'Kosong'
                                ? 'text-slate-400'
                                : 'text-violet-700'
                          }`}
                        >
                          {slot.statusLabel}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">{slot.name}</p>
                      <p className="text-xs text-slate-500 truncate">{slot.subtitle}</p>
                      {isAdmin && slot.teacherUid && onReassignTeacher && classes.length > 1 && (
                        <select
                          aria-label={`Pindahkan level ${slot.name}`}
                          value={activeClass.id}
                          onChange={(e) => {
                            const nextCls = classes.find((c) => c.id === e.target.value);
                            if (nextCls && slot.teacherUid) {
                              void onReassignTeacher(slot.teacherUid, nextCls.id, nextCls.name);
                            }
                          }}
                          className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                        >
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              Tempatkan di Kelompok {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
                </div>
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
              Daftar Peserta Didik {activeClass ? `Kelompok ${activeClass.name}` : ''} ({filteredStudents.length})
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
                ? 'Belum ada kelompok belajar. Lengkapi 3 kelompok belajar (Bintang, Bulan, Matahari) terlebih dahulu.'
                : `Belum ada peserta didik pada Kelompok ${activeClass?.name || 'ini'}.`}
            </p>
            <button
              type="button"
              onClick={classes.length === 0 ? handleEnsureGroups : openNewStudent}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {classes.length === 0
                ? 'Buat Kelompok Bintang, Bulan & Matahari'
                : 'Tambah Siswa ke Kelompok Ini'}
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
                          {onOpenStudentNotes && (
                            <button
                              type="button"
                              onClick={() => onOpenStudentNotes(stu)}
                              title="Catatan Harian Belajar"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <NotebookPen className="w-4 h-4" />
                            </button>
                          )}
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
                            title="Edit & Pindah Kelompok Siswa"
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

      {/* Modal Tambah / Edit Kelompok (Maks 3 Guru) */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveClassSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 space-y-4 my-8"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingClass ? 'Ubah Kelompok Belajar & Tim 3 Guru' : 'Tambah Kelompok Belajar Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kelompok</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bintang / Bulan / Matahari"
                  value={clsName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setClsName(val);
                    const matched = CLASS_LEVELS.find(
                      (l) => l.name.toLowerCase() === val.trim().toLowerCase()
                    );
                    if (matched) setClsLevelOrder(matched.levelOrder);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Urutan Level (1 terendah)
                </label>
                <select
                  value={clsLevelOrder}
                  onChange={(e) => setClsLevelOrder(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value={1}>Level 1 (Awal — Bintang)</option>
                  <option value={2}>Level 2 (Menengah — Bulan)</option>
                  <option value={3}>Level 3 (Lanjutan — Matahari)</option>
                </select>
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
            </div>

            {/* 3 Teachers per group */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <p className="text-xs font-semibold text-slate-800">
                Daftar 3 Guru Pengampu Kelompok
              </p>
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {idx === 0 ? 'Guru 1 (Wali Kelas Utama)' : `Guru ${idx + 1} (Pendamping)`}
                    </label>
                    <input
                      type="text"
                      required={idx === 0}
                      placeholder={idx === 0 ? 'Nama Wali Kelas Utama' : `Nama Guru ${idx + 1} (opsional)`}
                      value={clsTeacherNames[idx] || ''}
                      onChange={(e) => {
                        const next = [...clsTeacherNames];
                        next[idx] = e.target.value;
                        setClsTeacherNames(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Email Guru {idx + 1} (opsional)
                    </label>
                    <input
                      type="email"
                      placeholder={`guru${idx + 1}@gmail.com`}
                      value={clsTeacherEmails[idx] || ''}
                      onChange={(e) => {
                        const next = [...clsTeacherEmails];
                        next[idx] = e.target.value;
                        setClsTeacherEmails(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NUPTK Wali Kelas</label>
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

      {/* Modal Tambah / Edit Siswa (dengan Pemilihan Level Kelompok) */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStudentSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900">
              {editingStudent ? 'Ubah Data & Level Peserta Didik' : 'Tambah Peserta Didik Baru'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Penempatan Level Kelompok (Terendah ke Tertinggi)
                </label>
                <select
                  value={stuClassId}
                  onChange={(e) => handleStudentClassChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {studentClassOptions.map((c) => {
                    const meta = getLevelMetaForClass(c);
                    return (
                      <option key={c.id} value={c.id}>
                        Level {meta.levelOrder} · Kelompok {c.name} ({meta.defaultAgeLabel}) — {c.academicYear}
                      </option>
                    );
                  })}
                </select>
                {!isAdmin && !editingStudent && assignedClassId && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Siswa baru ditempatkan pada kelompok binaan Anda. Gunakan menu Ubah Siswa untuk menaikkan level kelompok siswa.
                  </p>
                )}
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
                  onChange={(e) => {
                    setStuAgeLabel(e.target.value);
                    setAgeManuallyEdited(true);
                  }}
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
