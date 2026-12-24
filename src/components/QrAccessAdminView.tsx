import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CLASS_LEVELS,
  MAX_TEACHERS_PER_GROUP,
  QR_PASS_STATUS_META,
  buildQrLoginUrl,
  type ClassGroup,
  type QrAccessPass,
  type QrPassRole,
  type QrPassStatus,
  type Student,
  type TeacherInvite,
  type TeacherProfile,
} from '../types/raport';
import { QrCodeMatrix, downloadQrPassCardPng } from './QrCodeMatrix';

interface QrAccessAdminViewProps {
  qrPasses: QrAccessPass[];
  classes: ClassGroup[];
  students: Student[];
  teachers: TeacherProfile[];
  teacherInvites: TeacherInvite[];
  isAdmin: boolean;
  assignedClassId?: string;
  onSyncAutoPasses: () => Promise<number>;
  onAddTeacherManual: (input: {
    name: string;
    email: string;
    nuptk: string;
    assignedClassId: string;
    assignedClassName: string;
    initialQrStatus: 'pending' | 'active';
  }) => Promise<string>;
  onAddParentManual: (input: {
    parentName: string;
    parentEmail: string;
    existingStudent?: Student;
    newStudent?: {
      classId: string;
      className: string;
      fullName: string;
      nickname: string;
      ageLabel: string;
      heightCm: number;
      weightKg: number;
    };
  }) => Promise<void>;
  onApproveTeacherPass: (
    pass: QrAccessPass,
    targetClass: ClassGroup,
    nuptk?: string
  ) => Promise<void>;
  onRegeneratePass: (pass: QrAccessPass) => Promise<void>;
  onRevokePass: (passId: string) => Promise<void>;
  onDeletePass: (passId: string) => Promise<void>;
  onEnsureThreeGroups: () => Promise<void>;
}

function getLevelOrder(cg: ClassGroup): number {
  const preset = CLASS_LEVELS.find(
    (l) => l.id === cg.id || l.name.toLowerCase() === cg.name.trim().toLowerCase()
  );
  return preset ? preset.levelOrder : cg.levelOrder || 99;
}

export function QrAccessAdminView({
  qrPasses,
  classes,
  students,
  teachers,
  teacherInvites,
  isAdmin,
  assignedClassId,
  onSyncAutoPasses,
  onAddTeacherManual,
  onAddParentManual,
  onApproveTeacherPass,
  onRegeneratePass,
  onRevokePass,
  onDeletePass,
  onEnsureThreeGroups,
}: QrAccessAdminViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | QrPassRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | QrPassStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyPassId, setBusyPassId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Per-pending-request selected class override when Admin approves
  const [approvalClassByPass, setApprovalClassByPass] = useState<Record<string, string>>({});

  // Manual Teacher Modal
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [tchName, setTchName] = useState('');
  const [tchEmail, setTchEmail] = useState('');
  const [tchNuptk, setTchNuptk] = useState('');
  const [tchClassId, setTchClassId] = useState('');
  const [tchInitialStatus, setTchInitialStatus] = useState<'active' | 'pending'>('active');
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Manual Parent Modal
  const [parentModalOpen, setParentModalOpen] = useState(false);
  const [parentMode, setParentMode] = useState<'existing' | 'new'>('new');
  const [parName, setParName] = useState('');
  const [parEmail, setParEmail] = useState('');
  const [parStudentId, setParStudentId] = useState('');
  const [parClassId, setParClassId] = useState('');
  const [parChildFullName, setParChildFullName] = useState('');
  const [parChildNickname, setParChildNickname] = useState('');
  const [parChildAge, setParChildAge] = useState('4 – 5 tahun');
  const [parChildHeight, setParChildHeight] = useState(112);
  const [parChildWeight, setParChildWeight] = useState(20);
  const [savingParent, setSavingParent] = useState(false);

  const getGroupTeacherOccupancy = (classId: string) => {
    const activeTeachers = teachers.filter((t) => t.assignedClassId === classId).length;
    const pendingInvites = teacherInvites.filter(
      (inv) => !inv.used && inv.assignedClassId === classId
    ).length;
    return activeTeachers + pendingInvites;
  };

  const pendingApprovals = useMemo(
    () => qrPasses.filter((p) => p.status === 'pending'),
    [qrPasses]
  );

  // Count authorized records missing any non-revoked QR pass
  const missingAutoCount = useMemo(() => {
    let missing = 0;
    const teacherEmails = new Set(
      qrPasses
        .filter((p) => p.targetRole === 'teacher' && p.status !== 'revoked')
        .map((p) => p.email.toLowerCase())
    );
    const parentKeys = new Set(
      qrPasses
        .filter((p) => p.targetRole === 'parent' && p.status !== 'revoked')
        .map((p) => `${p.email.toLowerCase()}:${p.studentId}`)
    );

    if (isAdmin) {
      for (const inv of teacherInvites) {
        const cleanEmail = inv.email.trim().toLowerCase();
        if (cleanEmail && cleanEmail.includes('@') && inv.assignedClassId && !teacherEmails.has(cleanEmail)) {
          missing += 1;
          teacherEmails.add(cleanEmail);
        }
      }
    }

    for (const stu of students) {
      const cleanEmail = stu.parentEmail.trim().toLowerCase();
      if (cleanEmail && cleanEmail.includes('@') && stu.classId) {
        const key = `${cleanEmail}:${stu.id}`;
        if (!parentKeys.has(key)) {
          missing += 1;
          parentKeys.add(key);
        }
      }
    }
    return missing;
  }, [qrPasses, teacherInvites, students, isAdmin]);

  const stats = useMemo(() => {
    const pending = qrPasses.filter((p) => p.status === 'pending').length;
    const active = qrPasses.filter((p) => p.status === 'active').length;
    const claimed = qrPasses.filter((p) => p.status === 'claimed').length;
    const activeTeachers = qrPasses.filter((p) => p.targetRole === 'teacher' && p.status !== 'revoked').length;
    const activeParents = qrPasses.filter((p) => p.targetRole === 'parent' && p.status !== 'revoked').length;
    return {
      total: qrPasses.length,
      pending,
      active,
      claimed,
      activeTeachers,
      activeParents,
    };
  }, [qrPasses]);

  const filteredPasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return qrPasses.filter((pass) => {
      if (roleFilter !== 'all' && pass.targetRole !== roleFilter) return false;
      if (statusFilter !== 'all' && pass.status !== statusFilter) return false;
      if (q) {
        const hay = `${pass.fullName} ${pass.email} ${pass.studentName} ${pass.className} ${pass.passCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [qrPasses, roleFilter, statusFilter, searchQuery]);

  const classOptions = isAdmin
    ? classes
    : assignedClassId
      ? classes.filter((c) => c.id === assignedClassId)
      : classes;

  const handleSyncClick = async () => {
    setSyncing(true);
    setActionError(null);
    setSyncMessage(null);
    try {
      const created = await onSyncAutoPasses();
      setSyncMessage(
        created > 0
          ? `${created} kode QR baru berhasil dibuat otomatis untuk akun yang telah diotorisasi.`
          : 'Semua guru dan orang tua terdaftar sudah memiliki kode QR.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyinkronkan kode QR.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyLink = async (pass: QrAccessPass) => {
    try {
      await navigator.clipboard.writeText(buildQrLoginUrl(pass.passCode));
      setCopiedId(pass.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === pass.id ? null : prev)), 2000);
    } catch {
      setActionError('Gagal menyalin tautan. Anda dapat mengunduh kartu QR secara langsung.');
    }
  };

  const handleDownload = async (pass: QrAccessPass) => {
    setBusyPassId(pass.id);
    setActionError(null);
    try {
      await downloadQrPassCardPng(pass);
    } catch {
      setActionError('Gagal mengunduh gambar kartu QR.');
    } finally {
      setBusyPassId(null);
    }
  };

  const handleApprove = async (pass: QrAccessPass) => {
    const selectedId = approvalClassByPass[pass.id] || pass.classId;
    const targetCls =
      classes.find((c) => c.id === selectedId) ||
      classes.find((c) => c.name.trim().toLowerCase() === pass.className.trim().toLowerCase()) ||
      classes[0];
    if (!targetCls) {
      setActionError('Buat kelompok belajar Bintang, Bulan, dan Matahari terlebih dahulu sebelum menyetujui guru.');
      return;
    }
    setBusyPassId(pass.id);
    setActionError(null);
    setSyncMessage(null);
    try {
      await onApproveTeacherPass(pass, targetCls, '');
      setSyncMessage(
        `Persetujuan selesai! Kartu QR aktif untuk ${pass.fullName} (Kelompok ${targetCls.name}) telah siap dikirim.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyetujui permohonan QR guru.');
    } finally {
      setBusyPassId(null);
    }
  };

  const handleRegenerate = async (pass: QrAccessPass) => {
    setBusyPassId(pass.id);
    setActionError(null);
    try {
      await onRegeneratePass(pass);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui kode QR.');
    } finally {
      setBusyPassId(null);
    }
  };

  const handleRevoke = async (passId: string) => {
    setBusyPassId(passId);
    setActionError(null);
    try {
      await onRevokePass(passId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mencabut kode QR.');
    } finally {
      setBusyPassId(null);
    }
  };

  const handleDelete = async (passId: string) => {
    setBusyPassId(passId);
    setActionError(null);
    try {
      await onDeletePass(passId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus kode QR.');
    } finally {
      setBusyPassId(null);
    }
  };

  const openTeacherModal = () => {
    setActionError(null);
    const firstAvailable = classes.find((c) => getGroupTeacherOccupancy(c.id) < MAX_TEACHERS_PER_GROUP);
    setTchClassId(firstAvailable?.id || classes[0]?.id || '');
    setTchName('');
    setTchEmail('');
    setTchNuptk('');
    setTchInitialStatus('active');
    setTeacherModalOpen(true);
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = classes.find((c) => c.id === tchClassId);
    if (!targetCls) {
      setActionError('Pilih kelompok penempatan guru terlebih dahulu.');
      return;
    }
    setSavingTeacher(true);
    setActionError(null);
    setSyncMessage(null);
    try {
      await onAddTeacherManual({
        name: tchName.trim(),
        email: tchEmail.trim().toLowerCase(),
        nuptk: tchNuptk.trim(),
        assignedClassId: targetCls.id,
        assignedClassName: targetCls.name,
        initialQrStatus: tchInitialStatus,
      });
      setTeacherModalOpen(false);
      setSyncMessage(
        tchInitialStatus === 'active'
          ? `Guru ${tchName.trim()} ditambahkan & disetujui. Kartu QR aktif siap dibagikan untuk login di browser guru.`
          : `Guru ${tchName.trim()} ditambahkan dalam status Menunggu Persetujuan Admin. Klik Setujui & Aktifkan QR bila sudah siap.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menambahkan guru secara manual.');
    } finally {
      setSavingTeacher(false);
    }
  };

  const openParentModal = () => {
    setActionError(null);
    setParentMode(students.length > 0 ? 'existing' : 'new');
    setParName('');
    setParEmail('');
    setParStudentId(students[0]?.id || '');
    setParClassId(assignedClassId || classes[0]?.id || '');
    setParChildFullName('');
    setParChildNickname('');
    setParChildAge('4 – 5 tahun');
    setParChildHeight(112);
    setParChildWeight(20);
    setParentModalOpen(true);
  };

  const handleParentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingParent(true);
    setActionError(null);
    setSyncMessage(null);
    try {
      if (parentMode === 'existing') {
        const stu = students.find((s) => s.id === parStudentId);
        if (!stu) throw new Error('Pilih anak didik terlebih dahulu.');
        await onAddParentManual({
          parentName: parName.trim() || stu.parentName,
          parentEmail: parEmail.trim().toLowerCase(),
          existingStudent: stu,
        });
        setSyncMessage(
          `Akun orang tua ${parEmail.trim().toLowerCase()} ditautkan ke ${stu.fullName} dan kartu QR aktif telah diterbitkan.`
        );
      } else {
        const targetCls = classes.find((c) => c.id === parClassId) || classOptions[0];
        if (!targetCls) throw new Error('Buat kelompok belajar terlebih dahulu.');
        await onAddParentManual({
          parentName: parName.trim(),
          parentEmail: parEmail.trim().toLowerCase(),
          newStudent: {
            classId: targetCls.id,
            className: targetCls.name,
            fullName: parChildFullName.trim(),
            nickname: parChildNickname.trim() || parChildFullName.trim().split(' ')[0],
            ageLabel: parChildAge.trim() || '4 – 5 tahun',
            heightCm: Number(parChildHeight) || 112,
            weightKg: Number(parChildWeight) || 20,
          },
        });
        setSyncMessage(
          `Data siswa ${parChildFullName.trim()} dan orang tua ${parEmail.trim().toLowerCase()} berhasil ditambahkan beserta kartu QR aktif.`
        );
      }
      setParentModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menambahkan orang tua secara manual.');
    } finally {
      setSavingParent(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {isAdmin ? 'Panel Admin Sekolah' : 'Portal Guru Kelas'} · Otorisasi Akun & Kartu QR Login
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Manajemen Akses & Generator QR Code
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={openTeacherModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Guru Manual
              </button>
            )}
            <button
              type="button"
              onClick={openParentModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5" />
              Tambah Orang Tua Manual
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing
                ? 'Menyinkronkan...'
                : missingAutoCount > 0
                  ? `Generate QR Otomatis (${missingAutoCount})`
                  : 'Sinkronkan QR Otomatis'}
            </button>
          </div>
        </div>

        {syncMessage && (
          <p className="mt-4 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
            {syncMessage}
          </p>
        )}
        {actionError && (
          <p className="mt-4 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5">
            {actionError}
          </p>
        )}

        {/* Filter Bar */}
        <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: `Semua (${qrPasses.length})` },
                  { id: 'teacher', label: `Guru (${stats.activeTeachers})` },
                  { id: 'parent', label: `Orang Tua (${stats.activeParents})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    roleFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter status QR"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | QrPassStatus)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu Persetujuan Admin</option>
              <option value="active">Aktif · Siap Dipindai</option>
              <option value="claimed">Terverifikasi</option>
              <option value="revoked">Dicabut / Ditolak</option>
            </select>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, email, siswa, kode QR..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Admin Pending Approval Queue */}
      {isAdmin && pendingApprovals.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-bold text-amber-950">
                  Persetujuan QR Guru Menunggu Tindakan Admin ({pendingApprovals.length})
                </h3>
                <p className="text-xs text-amber-900/80 mt-0.5">
                  Kode QR belum aktif sebelum Anda menyetujuinya. Setelah disetujui, guru dapat mengunduh atau memindai QR tersebut untuk login dari browsernya masing-masing.
                </p>
              </div>
            </div>
            {classes.length === 0 && (
              <button
                type="button"
                onClick={onEnsureThreeGroups}
                className="px-3 py-1.5 text-xs font-medium text-white bg-amber-700 hover:bg-amber-800 rounded-lg whitespace-nowrap shrink-0"
              >
                Buat Kelompok Bintang, Bulan & Matahari
              </button>
            )}
          </div>

          <div className="divide-y divide-amber-200/80 bg-white border border-amber-200 rounded-lg overflow-hidden">
            {pendingApprovals.map((pass) => {
              const isBusy = busyPassId === pass.id;
              const defaultClassId =
                approvalClassByPass[pass.id] ||
                classes.find((c) => c.id === pass.classId)?.id ||
                classes.find((c) => c.name.trim().toLowerCase() === pass.className.trim().toLowerCase())?.id ||
                classes[0]?.id ||
                '';

              return (
                <div
                  key={pass.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{pass.fullName}</p>
                    <p className="text-xs font-mono text-slate-600 mt-0.5 break-all">
                      {pass.email} · Usulan Kelompok {pass.className}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {classes.length > 0 && (
                      <select
                        aria-label={`Pilih penempatan kelompok untuk ${pass.fullName}`}
                        value={defaultClassId}
                        onChange={(e) =>
                          setApprovalClassByPass((prev) => ({
                            ...prev,
                            [pass.id]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        {classes.map((c) => {
                          const occ = getGroupTeacherOccupancy(c.id);
                          return (
                            <option key={c.id} value={c.id}>
                              Lv.{getLevelOrder(c)} {c.name} ({occ}/{MAX_TEACHERS_PER_GROUP} guru)
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <button
                      type="button"
                      disabled={isBusy || classes.length === 0}
                      onClick={() => handleApprove(pass)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBusy ? 'Memproses...' : 'Setujui & Aktifkan QR'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRevoke(pass.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Tolak
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Kartu QR</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.activeTeachers} guru · {stats.activeParents} orang tua
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Persetujuan</p>
          <p
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              stats.pending > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {stats.pending}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.pending > 0 ? 'Perlu persetujuan Admin' : 'Tidak ada antrean'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Siap Dipindai</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {stats.active}
          </p>
          <p className="text-xs text-slate-500 mt-1">Menunggu login perdana</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sudah Terverifikasi</p>
          <p className="font-mono text-2xl font-bold text-sky-700 mt-1 tabular-nums">
            {stats.claimed}
          </p>
          <p className="text-xs text-slate-500 mt-1">Aktif dipakai login</p>
        </div>
      </div>

      {/* QR Pass Grid */}
      {filteredPasses.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <QrCode className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada kartu QR pada filter ini
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Tambahkan guru atau orang tua secara manual untuk langsung menerbitkan kartu QR login, atau sinkronkan seluruh akun yang sudah terdaftar.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={openTeacherModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Guru Manual
              </button>
            )}
            <button
              type="button"
              onClick={openParentModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" />
              Tambah Orang Tua Manual
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPasses.map((pass) => {
            const statusMeta = QR_PASS_STATUS_META[pass.status];
            const isBusy = busyPassId === pass.id;
            const qrUrl = buildQrLoginUrl(pass.passCode);
            const isRevoked = pass.status === 'revoked';
            const isPending = pass.status === 'pending';

            return (
              <article
                key={pass.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Zero-pill metadata top line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-violet-700">
                      {pass.targetRole === 'teacher' ? 'Guru Kelas' : 'Orang Tua Murid'}
                    </span>
                    <span className="font-medium" style={{ color: statusMeta.color }}>
                      {statusMeta.label}
                    </span>
                  </div>

                  {/* QR + Identity Row */}
                  <div className="flex items-start gap-4">
                    {isPending ? (
                      <div className="shrink-0 w-[120px] h-[120px] bg-amber-50 border border-dashed border-amber-300 rounded-lg flex flex-col items-center justify-center p-2 text-center">
                        <Clock className="w-6 h-6 text-amber-600 mb-1.5" />
                        <span className="text-[11px] font-medium text-amber-900 leading-tight">
                          QR terbit setelah disetujui Admin
                        </span>
                      </div>
                    ) : (
                      <div
                        className={`shrink-0 p-2 bg-slate-50 border border-slate-200 rounded-lg ${
                          isRevoked ? 'opacity-35 grayscale' : ''
                        }`}
                      >
                        <QrCodeMatrix value={qrUrl} size={104} showLogo />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                        {pass.fullName}
                      </h3>
                      <p className="text-xs font-mono text-slate-600 truncate" title={pass.email}>
                        {pass.email}
                      </p>
                      <p className="text-xs text-slate-500">
                        {pass.targetRole === 'teacher'
                          ? `Kelompok ${pass.className}`
                          : `Wali ${pass.studentName || 'Siswa'} · ${pass.className}`}
                      </p>
                      {!isPending && (
                        <p className="pt-1 text-[11px] font-mono font-semibold text-slate-800 break-all">
                          {pass.passCode}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {isPending && isAdmin ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApprove(pass)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Setujui & Aktifkan QR
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy || isRevoked || isPending}
                        onClick={() => handleDownload(pass)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh PNG
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || isRevoked || isPending}
                        onClick={() => handleCopyLink(pass)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap disabled:opacity-40"
                      >
                        {copiedId === pass.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Salin Link
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    {!isPending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRegenerate(pass)}
                        title="Buat ulang kode QR baru"
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-40"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!isRevoked && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRevoke(pass.id)}
                        title={isPending ? 'Tolak permohonan QR ini' : 'Cabut akses kode QR ini'}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-40"
                      >
                        <Ban className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isAdmin && isRevoked && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(pass.id)}
                        title="Hapus riwayat QR dicabut"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Tambah Guru Manual (Admin) */}
      {teacherModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleTeacherSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Tambah Guru Secara Manual
              </h3>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                aria-label="Tutup modal tambah guru"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {classes.length === 0 ? (
              <div className="space-y-3 text-sm text-slate-600">
                <p>Buat kelompok belajar (Bintang, Bulan, Matahari) terlebih dahulu sebelum menambahkan guru.</p>
                <button
                  type="button"
                  onClick={async () => {
                    await onEnsureThreeGroups();
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Buat Kelompok Bintang, Bulan & Matahari
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Penempatan Kelompok Level (Maks. 3 Guru)
                  </label>
                  <select
                    required
                    value={tchClassId}
                    onChange={(e) => setTchClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {classes.map((c) => {
                      const occ = getGroupTeacherOccupancy(c.id);
                      const isFull = occ >= MAX_TEACHERS_PER_GROUP;
                      return (
                        <option key={c.id} value={c.id} disabled={isFull}>
                          Lv.{getLevelOrder(c)} {c.name} ({occ}/{MAX_TEACHERS_PER_GROUP} guru{isFull ? ' · Penuh' : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Lengkap Guru
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Mariani Hustanti, S.E."
                    value={tchName}
                    onChange={(e) => setTchName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Email Google Guru
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="guru@gmail.com"
                    value={tchEmail}
                    onChange={(e) => setTchEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    NUPTK (opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="-"
                    value={tchNuptk}
                    onChange={(e) => setTchNuptk(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Status Persetujuan & QR Code
                  </label>
                  <select
                    value={tchInitialStatus}
                    onChange={(e) =>
                      setTchInitialStatus(e.target.value === 'pending' ? 'pending' : 'active')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="active">Langsung Setujui & Aktifkan QR Login</option>
                    <option value="pending">Simpan Menunggu Persetujuan Admin</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              {classes.length > 0 && (
                <button
                  type="submit"
                  disabled={savingTeacher}
                  className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
                >
                  {savingTeacher ? 'Menyimpan...' : 'Simpan Guru & QR'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah Orang Tua / Wali Manual */}
      {parentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleParentSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Tambah Orang Tua / Wali Secara Manual
              </h3>
              <button
                type="button"
                onClick={() => setParentModalOpen(false)}
                aria-label="Tutup modal tambah orang tua"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {students.length > 0 && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full">
                <button
                  type="button"
                  onClick={() => setParentMode('existing')}
                  className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    parentMode === 'existing'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tautkan ke Siswa Ada
                </button>
                <button
                  type="button"
                  onClick={() => setParentMode('new')}
                  className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    parentMode === 'new'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tambah Siswa + Orang Tua Baru
                </button>
              </div>
            )}

            <div className="space-y-3.5">
              {parentMode === 'existing' && students.length > 0 ? (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pilih Anak Didik
                  </label>
                  <select
                    required
                    value={parStudentId}
                    onChange={(e) => {
                      setParStudentId(e.target.value);
                      const stu = students.find((s) => s.id === e.target.value);
                      if (stu && !parName) setParName(stu.parentName || '');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} (Kelompok {s.className})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Kelompok Belajar Anak
                    </label>
                    <select
                      required
                      value={parClassId}
                      onChange={(e) => setParClassId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {classOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          Lv.{getLevelOrder(c)} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Nama Lengkap Anak Didik
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Nama lengkap siswa"
                      value={parChildFullName}
                      onChange={(e) => setParChildFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Nama Panggilan
                    </label>
                    <input
                      type="text"
                      placeholder="Panggilan"
                      value={parChildNickname}
                      onChange={(e) => setParChildNickname(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Usia
                    </label>
                    <input
                      type="text"
                      value={parChildAge}
                      onChange={(e) => setParChildAge(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Tinggi Badan (cm)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={200}
                      value={parChildHeight}
                      onChange={(e) => setParChildHeight(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Berat Badan (kg)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={parChildWeight}
                      onChange={(e) => setParChildWeight(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap Orang Tua / Wali
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Ibu Siti / Bapak Budi"
                  value={parName}
                  onChange={(e) => setParName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email Google Orang Tua / Wali
                </label>
                <input
                  type="email"
                  required
                  placeholder="orangtua@gmail.com"
                  value={parEmail}
                  onChange={(e) => setParEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setParentModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingParent}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
              >
                {savingParent ? 'Menyimpan...' : 'Simpan Orang Tua & QR'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
