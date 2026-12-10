import { useState } from 'react';
import { X, TrendingUp } from 'lucide-react';
import { LEVEL_META, scoreToLevel, type Student } from '../types/raport';

interface AssessmentModalProps {
  student: Student;
  onClose: () => void;
  onSave: (input: {
    periodLabel: string;
    recordedDate: string;
    semester: '1' | '2';
    agamaScore: number;
    jatiDiriScore: number;
    literasiStemScore: number;
    heightCm: number;
    weightKg: number;
    note: string;
  }) => Promise<void>;
}

export function AssessmentModal({ student, onClose, onSave }: AssessmentModalProps) {
  const [periodLabel, setPeriodLabel] = useState('Agu 2026 (Sem 1)');
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [semester, setSemester] = useState<'1' | '2'>('2');
  const [agamaScore, setAgamaScore] = useState(3.5);
  const [jatiDiriScore, setJatiDiriScore] = useState(3.5);
  const [literasiStemScore, setLiterasiStemScore] = useState(3.5);
  const [heightCm, setHeightCm] = useState(student.heightCm);
  const [weightKg, setWeightKg] = useState(student.weightKg);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        periodLabel,
        recordedDate,
        semester,
        agamaScore,
        jatiDiriScore,
        literasiStemScore,
        heightCm,
        weightKg,
        note,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Catat Penilaian Berkala & Kirim Notifikasi</p>
            <h3 className="font-display text-lg font-semibold text-slate-900">{student.fullName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form penilaian"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Label Periode</label>
            <input
              type="text"
              required
              value={periodLabel}
              onChange={(e) => setPeriodLabel(e.target.value)}
              placeholder="Mis. Jul 2026"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Observasi</label>
            <input
              type="date"
              required
              value={recordedDate}
              onChange={(e) => setRecordedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value === '1' ? '1' : '2')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
            </select>
          </div>
        </div>

        {/* 3 Sliders for PAUD scale 1.0 - 4.0 */}
        <div className="space-y-4 pt-2">
          {[
            {
              label: '01. Nilai Agama & Budi Pekerti',
              value: agamaScore,
              onChange: setAgamaScore,
            },
            {
              label: '02. Jati Diri',
              value: jatiDiriScore,
              onChange: setJatiDiriScore,
            },
            {
              label: '03. Literasi, Matematika, Sains, Teknologi & Seni',
              value: literasiStemScore,
              onChange: setLiterasiStemScore,
            },
          ].map((item) => {
            const lvl = scoreToLevel(item.value);
            return (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="font-mono font-semibold tabular-nums" style={{ color: LEVEL_META[lvl].color }}>
                    {item.value.toFixed(1)} · {LEVEL_META[lvl].shortLabel} ({LEVEL_META[lvl].label})
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.1}
                  value={item.value}
                  onChange={(e) => item.onChange(Number(e.target.value))}
                  className="w-full accent-violet-700"
                />
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tinggi Badan (cm)</label>
            <input
              type="number"
              min={50}
              max={200}
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Berat Badan (kg)</label>
            <input
              type="number"
              min={5}
              max={100}
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Catatan Observasi Guru</label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Ananda mampu memimpin doa harian dan antusias saat kegiatan senam irama."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
          >
            <TrendingUp className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Nilai & Notifikasi Wali'}
          </button>
        </div>
      </form>
    </div>
  );
}
