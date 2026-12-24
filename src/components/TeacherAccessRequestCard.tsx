import { useState } from 'react';
import { Clock, Send, ShieldAlert } from 'lucide-react';
import { CLASS_LEVELS, type QrAccessPass } from '../types/raport';

interface TeacherAccessRequestCardProps {
  userEmail: string;
  defaultName: string;
  myQrPasses: QrAccessPass[];
  onSubmitRequest: (input: {
    fullName: string;
    classId: string;
    className: string;
  }) => Promise<void>;
}

export function TeacherAccessRequestCard({
  userEmail,
  defaultName,
  myQrPasses,
  onSubmitRequest,
}: TeacherAccessRequestCardProps) {
  const [fullName, setFullName] = useState(defaultName);
  const [classId, setClassId] = useState<string>(CLASS_LEVELS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const pendingTeacherReq = myQrPasses.find(
    (p) => p.targetRole === 'teacher' && p.status === 'pending'
  );
  const revokedTeacherReq = myQrPasses.find(
    (p) => p.targetRole === 'teacher' && p.status === 'revoked'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetLevel = CLASS_LEVELS.find((l) => l.id === classId) || CLASS_LEVELS[0];
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitRequest({
        fullName: fullName.trim() || defaultName || 'Calon Guru',
        classId: targetLevel.id,
        className: targetLevel.name,
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permohonan akses guru.');
    } finally {
      setSubmitting(false);
    }
  };

  if (pendingTeacherReq) {
    return (
      <div className="mt-6 pt-6 border-t border-slate-200 text-left">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-950">
              Permohonan Akses Guru Menunggu Persetujuan Admin
            </p>
            <p className="text-xs text-amber-900 leading-relaxed">
              Nama: <strong>{pendingTeacherReq.fullName}</strong> · Email:{' '}
              <span className="font-mono">{pendingTeacherReq.email}</span> · Usulan Kelompok{' '}
              <strong>{pendingTeacherReq.className}</strong>.
            </p>
            <p className="text-xs text-amber-800">
              Kartu QR login guru akan aktif dan dapat diberikan oleh Admin setelah permohonan ini disetujui.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 pt-6 border-t border-slate-200 text-left space-y-4">
      {revokedTeacherReq && !showForm && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-rose-700 mt-0.5 shrink-0" />
          <p className="text-xs text-rose-800">
            Permohonan atau kartu QR guru sebelumnya telah dicabut/ditolak oleh Admin. Anda dapat menghubungi Admin atau mengajukan ulang permohonan akses.
          </p>
        </div>
      )}

      {!showForm ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Apakah Anda Guru Kelas BKB PAUD Pelangi Bangsa?
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Ajukan persetujuan Admin untuk memperoleh kartu QR login aktif di browser Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Ajukan Akses Guru
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3.5"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Formulir Permohonan Akses & QR Guru
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Email terdaftar: <span className="font-mono text-slate-800">{userEmail}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Lengkap Guru
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap beserta gelar"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Kelompok Level Tujuan
              </label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {CLASS_LEVELS.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.levelLabel} — Kelompok {lvl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Mengirim...' : 'Kirim ke Admin'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
