import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Download,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  QR_PASS_STATUS_META,
  buildQrLoginUrl,
  type ClassGroup,
  type QrAccessPass,
  type QrPassRole,
  type QrPassStatus,
  type Student,
  type TeacherInvite,
} from '../types/raport';
import { QrCodeMatrix, downloadQrPassCardPng } from './QrCodeMatrix';

interface QrAccessAdminViewProps {
  qrPasses: QrAccessPass[];
  classes: ClassGroup[];
  students: Student[];
  teacherInvites: TeacherInvite[];
  isAdmin: boolean;
  assignedClassId?: string;
  onSyncAutoPasses: () => Promise<number>;
  onCreatePass: (input: {
    targetRole: QrPassRole;
    email: string;
    fullName: string;
    studentId?: string;
    studentName?: string;
    classId: string;
    className: string;
    inviteCode?: string;
  }) => Promise<void>;
  onRegeneratePass: (pass: QrAccessPass) => Promise<void>;
  onRevokePass: (passId: string) => Promise<void>;
  onDeletePass: (passId: string) => Promise<void>;
}

export function QrAccessAdminView({
  qrPasses,
  classes,
  students,
  teacherInvites,
  isAdmin,
  assignedClassId,
  onSyncAutoPasses,
  onCreatePass,
  onRegeneratePass,
  onRevokePass,
  onDeletePass,
}: QrAccessAdminViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | QrPassRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | QrPassStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyPassId, setBusyPassId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Manual create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newRole, setNewRole] = useState<QrPassRole>(isAdmin ? 'teacher' : 'parent');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newClassId, setNewClassId] = useState(assignedClassId || classes[0]?.id || '');
  const [newStudentId, setNewStudentId] = useState('');
  const [creating, setCreating] = useState(false);

  // Calculate how many authorized accounts are still missing an active/claimed QR pass
  const missingAutoCount = useMemo(() => {
    let missing = 0;
    const activeTeacherEmails = new Set(
      qrPasses
        .filter((p) => p.targetRole === 'teacher' && p.status !== 'revoked')
        .map((p) => p.email.toLowerCase())
    );
    const activeParentKeys = new Set(
      qrPasses
        .filter((p) => p.targetRole === 'parent' && p.status !== 'revoked')
        .map((p) => `${p.email.toLowerCase()}:${p.studentId}`)
    );

    if (isAdmin) {
      for (const inv of teacherInvites) {
        const cleanEmail = inv.email.trim().toLowerCase();
        if (cleanEmail && cleanEmail.includes('@') && inv.assignedClassId && !activeTeacherEmails.has(cleanEmail)) {
          missing += 1;
          activeTeacherEmails.add(cleanEmail);
        }
      }
    }

    for (const stu of students) {
      const cleanEmail = stu.parentEmail.trim().toLowerCase();
      if (cleanEmail && cleanEmail.includes('@') && stu.classId) {
        const key = `${cleanEmail}:${stu.id}`;
        if (!activeParentKeys.has(key)) {
          missing += 1;
          activeParentKeys.add(key);
        }
      }
    }
    return missing;
  }, [qrPasses, teacherInvites, students, isAdmin]);

  const stats = useMemo(() => {
    const active = qrPasses.filter((p) => p.status === 'active').length;
    const claimed = qrPasses.filter((p) => p.status === 'claimed').length;
    const teachers = qrPasses.filter((p) => p.targetRole === 'teacher' && p.status !== 'revoked').length;
    const parents = qrPasses.filter((p) => p.targetRole === 'parent' && p.status !== 'revoked').length;
    return {
      total: qrPasses.length,
      active,
      claimed,
      teachers,
      parents,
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

  const handleSyncClick = async () => {
    setSyncing(true);
    setActionError(null);
    setSyncMessage(null);
    try {
      const created = await onSyncAutoPasses();
      setSyncMessage(
        created > 0
          ? `${created} kode QR baru berhasil dibuat otomatis untuk akun yang telah diotorisasi.`
          : 'Semua guru dan orang tua terdaftar sudah memiliki kode QR aktif.'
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

  const openCreateModal = () => {
    setActionError(null);
    setNewRole(isAdmin ? 'teacher' : 'parent');
    setNewEmail('');
    setNewName('');
    setNewClassId(assignedClassId || classes[0]?.id || '');
    setNewStudentId('');
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = classes.find((c) => c.id === newClassId) || classes[0];
    if (!targetCls) {
      setActionError('Pilih kelompok belajar terlebih dahulu.');
      return;
    }
    const targetStudent = newRole === 'parent' ? students.find((s) => s.id === newStudentId) : undefined;
    setCreating(true);
    setActionError(null);
    try {
      await onCreatePass({
        targetRole: newRole,
        email: newEmail.trim().toLowerCase(),
        fullName: newName.trim(),
        studentId: targetStudent?.id || '',
        studentName: targetStudent?.fullName || '',
        classId: targetCls.id,
        className: targetCls.name,
        inviteCode: '',
      });
      setCreateOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal membuat kartu QR baru.');
    } finally {
      setCreating(false);
    }
  };

  const classOptions = isAdmin
    ? classes
    : assignedClassId
      ? classes.filter((c) => c.id === assignedClassId)
      : classes;

  return (
    <div className="space-y-6">
      {/* Header & Primary Auto-Generate Action */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Otorisasi Akses Masuk · Kartu QR Guru Kelas & Orang Tua Murid
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Generator QR Login Otomatis
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncClick}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing
                ? 'Menyinkronkan...'
                : missingAutoCount > 0
                  ? `Generate QR Otomatis (${missingAutoCount} Belum Ada)`
                  : 'Sinkronkan QR Otomatis'}
            </button>
            {classOptions.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat QR Manual
              </button>
            )}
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
                  { id: 'teacher', label: `Guru (${stats.teachers})` },
                  { id: 'parent', label: `Orang Tua (${stats.parents})` },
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
              <option value="active">Aktif · Siap Dipindai</option>
              <option value="claimed">Terverifikasi</option>
              <option value="revoked">Dicabut</option>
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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Kartu QR</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.teachers} guru · {stats.parents} orang tua aktif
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
          <p className="text-xs text-slate-500 mt-1">Berhasil masuk dengan QR</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Belum Dibuatkan QR</p>
          <p
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              missingAutoCount > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {missingAutoCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {missingAutoCount > 0
              ? 'Klik Generate QR Otomatis'
              : 'Seluruh akun terdaftar tersinkron'}
          </p>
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
            QR akan dibuat otomatis setiap kali Anda mengundang guru baru atau menambahkan email orang tua siswa. Klik tombol di bawah untuk membuat QR bagi seluruh akun yang sudah terdaftar.
          </p>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncClick}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Generate QR Otomatis Sekarang
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPasses.map((pass) => {
            const statusMeta = QR_PASS_STATUS_META[pass.status];
            const isBusy = busyPassId === pass.id;
            const qrUrl = buildQrLoginUrl(pass.passCode);
            const isRevoked = pass.status === 'revoked';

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
                    <div
                      className={`shrink-0 p-2 bg-slate-50 border border-slate-200 rounded-lg ${
                        isRevoked ? 'opacity-35 grayscale' : ''
                      }`}
                    >
                      <QrCodeMatrix value={qrUrl} size={104} showLogo />
                    </div>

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
                      <p className="pt-1 text-[11px] font-mono font-semibold text-slate-800 break-all">
                        {pass.passCode}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy || isRevoked}
                      onClick={() => handleDownload(pass)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh PNG
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || isRevoked}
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

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRegenerate(pass)}
                      title="Buat ulang kode QR baru"
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    {!isRevoked && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRevoke(pass.id)}
                        title="Cabut akses kode QR ini"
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

      {/* Manual QR Pass Creation Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Buat Kartu QR Akses Baru
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup modal buat QR"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              {isAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Peran Pengguna
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as QrPassRole)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="teacher">Guru Kelas</option>
                    <option value="parent">Orang Tua / Wali Murid</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kelompok Belajar
                </label>
                <select
                  required
                  value={newClassId}
                  onChange={(e) => setNewClassId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelompok {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {newRole === 'parent' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pilih Anak Didik (opsional untuk isi otomatis)
                  </label>
                  <select
                    value={newStudentId}
                    onChange={(e) => {
                      const stuId = e.target.value;
                      setNewStudentId(stuId);
                      const stu = students.find((s) => s.id === stuId);
                      if (stu) {
                        setNewClassId(stu.classId);
                        if (!newName) setNewName(stu.parentName || `Orang Tua ${stu.nickname}`);
                        if (!newEmail && stu.parentEmail) setNewEmail(stu.parentEmail);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="">— Pilih Siswa —</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.className})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  placeholder={newRole === 'teacher' ? 'Nama Guru Kelas' : 'Nama Orang Tua / Wali'}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Email Google Terotorisasi
                </label>
                <input
                  type="email"
                  required
                  placeholder="nama@gmail.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
              >
                {creating ? 'Membuat QR...' : 'Generate QR'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
