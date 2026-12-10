import { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Save,
  X,
} from 'lucide-react';
import {
  ATTENDANCE_STATUS_META,
  formatMonthLabel,
  parseDailyLog,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassGroup,
  type Student,
} from '../types/raport';
import { exportMonthlyAttendancePdf } from '../lib/raportPdf';

interface AttendanceRecapViewProps {
  classes: ClassGroup[];
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  isTeacherMode: boolean;
  isAdmin: boolean;
  assignedClassId?: string;
  onSaveDailyAttendance: (
    monthKey: string,
    dayOfMonth: string,
    entries: Array<{
      student: Student;
      status: AttendanceStatus;
      existingRecord?: AttendanceRecord;
    }>
  ) => Promise<void>;
  onSaveMonthlySummary: (
    student: Student,
    monthKey: string,
    input: {
      effectiveDays: number;
      hadirDays: number;
      sickDays: number;
      permitDays: number;
      absentDays: number;
      note: string;
    },
    existingRecord?: AttendanceRecord
  ) => Promise<void>;
}

type AttendanceSubTab = 'recap' | 'daily';
type EvalFilter = 'all' | 'attention';

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

function getEvalCategory(ratePercent: number, hasData: boolean) {
  if (!hasData) {
    return { label: 'Belum Diinput', color: '#64748B' };
  }
  if (ratePercent >= 90) {
    return { label: 'Sangat Baik', color: '#059669' };
  }
  if (ratePercent >= 75) {
    return { label: 'Baik', color: '#0284C7' };
  }
  return { label: 'Perlu Perhatian', color: '#DC2626' };
}

export function AttendanceRecapView({
  classes,
  students,
  attendanceRecords,
  isTeacherMode,
  isAdmin,
  assignedClassId,
  onSaveDailyAttendance,
  onSaveMonthlySummary,
}: AttendanceRecapViewProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedMonth, setSelectedMonth] = useState<string>(todayIso.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string>(todayIso.slice(8, 10));
  const [selectedClassId, setSelectedClassId] = useState<string>(
    assignedClassId || (isAdmin ? 'ALL' : classes[0]?.id || 'ALL')
  );
  const [subTab, setSubTab] = useState<AttendanceSubTab>('recap');
  const [evalFilter, setEvalFilter] = useState<EvalFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Daily batch status draft keyed by studentId
  const [dailyDrafts, setDailyDrafts] = useState<Record<string, AttendanceStatus>>({});
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailySuccessMsg, setDailySuccessMsg] = useState<string | null>(null);

  // Edit single student monthly summary modal
  const [editingRow, setEditingRow] = useState<{
    student: Student;
    existing?: AttendanceRecord;
  } | null>(null);
  const [editEffective, setEditEffective] = useState(20);
  const [editHadir, setEditHadir] = useState(0);
  const [editSick, setEditSick] = useState(0);
  const [editPermit, setEditPermit] = useState(0);
  const [editAbsent, setEditAbsent] = useState(0);
  const [editNote, setEditNote] = useState('');
  const [savingSummary, setSavingSummary] = useState(false);

  // Scoped class filter
  const effectiveClassId =
    selectedClassId === 'ALL'
      ? isAdmin
        ? 'ALL'
        : classes[0]?.id || 'ALL'
      : classes.some((c) => c.id === selectedClassId)
        ? selectedClassId
        : classes[0]?.id || 'ALL';

  const activeClassObj = classes.find((c) => c.id === effectiveClassId);

  const scopedStudents = useMemo(() => {
    return students.filter((s) => {
      if (isTeacherMode && effectiveClassId !== 'ALL' && s.classId !== effectiveClassId) {
        return false;
      }
      if (
        searchQuery.trim() &&
        !s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !s.nickname.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [students, isTeacherMode, effectiveClassId, searchQuery]);

  // Map studentId -> AttendanceRecord for selectedMonth
  const monthRecordByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendanceRecords) {
      if (rec.monthKey === selectedMonth) {
        map.set(rec.studentId, rec);
      }
    }
    return map;
  }, [attendanceRecords, selectedMonth]);

  // Monthly recap rows
  const recapRows = useMemo(() => {
    return scopedStudents.map((stu) => {
      const rec = monthRecordByStudent.get(stu.id);
      const hadirDays = rec?.hadirDays ?? 0;
      const sickDays = rec?.sickDays ?? 0;
      const permitDays = rec?.permitDays ?? 0;
      const absentDays = rec?.absentDays ?? 0;
      const recordedSum = hadirDays + sickDays + permitDays + absentDays;
      const effectiveDays = rec ? Math.max(rec.effectiveDays, recordedSum) : 0;
      const denominator = effectiveDays > 0 ? effectiveDays : recordedSum;
      const ratePercent = denominator > 0 ? Math.min(100, (hadirDays / denominator) * 100) : 0;
      const hasData = Boolean(rec && (recordedSum > 0 || rec.effectiveDays > 0));
      return {
        student: stu,
        record: rec,
        effectiveDays,
        hadirDays,
        sickDays,
        permitDays,
        absentDays,
        ratePercent,
        hasData,
        note: rec?.note || '',
      };
    });
  }, [scopedStudents, monthRecordByStudent]);

  const filteredRecapRows = useMemo(() => {
    if (evalFilter === 'attention') {
      return recapRows.filter((r) => r.hasData && r.ratePercent < 85);
    }
    return recapRows;
  }, [recapRows, evalFilter]);

  // Class KPIs for selectedMonth
  const classKpi = useMemo(() => {
    const withData = recapRows.filter((r) => r.hasData);
    const totalHadir = recapRows.reduce((acc, r) => acc + r.hadirDays, 0);
    const totalSick = recapRows.reduce((acc, r) => acc + r.sickDays, 0);
    const totalPermit = recapRows.reduce((acc, r) => acc + r.permitDays, 0);
    const totalAbsent = recapRows.reduce((acc, r) => acc + r.absentDays, 0);
    const avgRate =
      withData.length > 0
        ? withData.reduce((acc, r) => acc + r.ratePercent, 0) / withData.length
        : 0;
    const needsAttentionCount = withData.filter((r) => r.ratePercent < 80).length;
    return {
      recordedStudents: withData.length,
      totalStudents: recapRows.length,
      totalHadir,
      totalSick,
      totalPermit,
      totalAbsent,
      avgRate,
      needsAttentionCount,
    };
  }, [recapRows]);

  // Multi-month trend across all months recorded for the scoped students
  const monthlyTrend = useMemo(() => {
    const allowedIds = new Set(scopedStudents.map((s) => s.id));
    const buckets = new Map<
      string,
      { monthKey: string; hadir: number; sickPermit: number; absent: number; effective: number }
    >();
    for (const rec of attendanceRecords) {
      if (!allowedIds.has(rec.studentId)) continue;
      const cur = buckets.get(rec.monthKey) || {
        monthKey: rec.monthKey,
        hadir: 0,
        sickPermit: 0,
        absent: 0,
        effective: 0,
      };
      const denom = Math.max(
        rec.effectiveDays,
        rec.hadirDays + rec.sickDays + rec.permitDays + rec.absentDays
      );
      cur.hadir += rec.hadirDays;
      cur.sickPermit += rec.sickDays + rec.permitDays;
      cur.absent += rec.absentDays;
      cur.effective += denom;
      buckets.set(rec.monthKey, cur);
    }
    return [...buckets.values()]
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-6)
      .map((b) => ({
        ...b,
        rate: b.effective > 0 ? Math.min(100, (b.hadir / b.effective) * 100) : 0,
      }));
  }, [attendanceRecords, scopedStudents]);

  // Helper to resolve current day status for a student in Daily Input view
  const getDayStatusForStudent = (stuId: string): AttendanceStatus => {
    if (dailyDrafts[stuId]) return dailyDrafts[stuId];
    const rec = monthRecordByStudent.get(stuId);
    if (rec?.dailyLog) {
      const parsed = parseDailyLog(rec.dailyLog);
      if (parsed[selectedDay]) return parsed[selectedDay];
    }
    return 'H';
  };

  const handleMarkAllHadir = () => {
    const next: Record<string, AttendanceStatus> = { ...dailyDrafts };
    for (const s of scopedStudents) {
      next[s.id] = 'H';
    }
    setDailyDrafts(next);
  };

  const handleSaveDailySubmit = async () => {
    if (scopedStudents.length === 0) return;
    setSavingDaily(true);
    setDailySuccessMsg(null);
    try {
      const entries = scopedStudents.map((stu) => ({
        student: stu,
        status: getDayStatusForStudent(stu.id),
        existingRecord: monthRecordByStudent.get(stu.id),
      }));
      await onSaveDailyAttendance(selectedMonth, selectedDay, entries);
      setDailyDrafts({});
      setDailySuccessMsg(
        `Absensi tanggal ${selectedDay} ${formatMonthLabel(selectedMonth)} untuk ${entries.length} siswa telah disimpan.`
      );
    } finally {
      setSavingDaily(false);
    }
  };

  const openEditSummaryModal = (stu: Student, rec?: AttendanceRecord) => {
    setEditingRow({ student: stu, existing: rec });
    setEditEffective(rec?.effectiveDays ?? 20);
    setEditHadir(rec?.hadirDays ?? 0);
    setEditSick(rec?.sickDays ?? 0);
    setEditPermit(rec?.permitDays ?? 0);
    setEditAbsent(rec?.absentDays ?? 0);
    setEditNote(rec?.note ?? '');
  };

  const handleSaveSummarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSavingSummary(true);
    try {
      await onSaveMonthlySummary(
        editingRow.student,
        selectedMonth,
        {
          effectiveDays: editEffective,
          hadirDays: editHadir,
          sickDays: editSick,
          permitDays: editPermit,
          absentDays: editAbsent,
          note: editNote,
        },
        editingRow.existing
      );
      setEditingRow(null);
    } finally {
      setSavingSummary(false);
    }
  };

  const handleExportPdf = () => {
    const classLabel = activeClassObj
      ? `Kelompok ${activeClassObj.name}`
      : 'Seluruh Kelompok';
    void exportMonthlyAttendancePdf(
      classLabel,
      selectedMonth,
      filteredRecapRows,
      activeClassObj?.teacherName
    );
  };

  const daysInMonth = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const total = new Date(y, m, 0).getDate() || 30;
    return Array.from({ length: total }, (_, i) => String(i + 1).padStart(2, '0'));
  }, [selectedMonth]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {isTeacherMode
                ? 'Evaluasi Kehadiran & Absensi Bulanan Kelas'
                : 'Pemantauan Kehadiran Bulanan Ananda'}
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Rekapitulasi Kehadiran · {formatMonthLabel(selectedMonth)}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Month Navigator */}
            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => {
                  setSelectedMonth((prev) => shiftMonthKey(prev, -1));
                  setDailyDrafts({});
                  setDailySuccessMsg(null);
                }}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                aria-label="Pilih bulan rekap absensi"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedMonth(e.target.value);
                    setDailyDrafts({});
                    setDailySuccessMsg(null);
                  }
                }}
                className="bg-transparent px-2 py-1 text-xs font-mono font-medium text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => {
                  setSelectedMonth((prev) => shiftMonthKey(prev, 1));
                  setDailyDrafts({});
                  setDailySuccessMsg(null);
                }}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {isTeacherMode && filteredRecapRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor Rekap PDF
              </button>
            )}
          </div>
        </div>

        {/* Group Filter + Sub-Mode Switcher */}
        {isTeacherMode && (
          <div className="pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setSelectedClassId('ALL')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    effectiveClassId === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Kelompok
                </button>
              )}
              {classes.map((cg) => (
                <button
                  key={cg.id}
                  type="button"
                  onClick={() => setSelectedClassId(cg.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    effectiveClassId === cg.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kelompok {cg.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSubTab('recap')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    subTab === 'recap'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rekapitulasi Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('daily')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    subTab === 'daily'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Input Absensi Harian
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Kehadiran</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {classKpi.recordedStudents > 0 ? `${classKpi.avgRate.toFixed(1)}%` : '0.0%'}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {classKpi.recordedStudents}/{classKpi.totalStudents} siswa terdata bulan ini
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Hari Hadir</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {classKpi.totalHadir}
          </p>
          <p className="text-xs text-slate-500 mt-1">Akumulasi kehadiran di kelas</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sakit & Izin</p>
          <p className="font-mono text-2xl font-bold text-sky-700 tabular-nums mt-1.5">
            {classKpi.totalSick} / {classKpi.totalPermit}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sakit (S) / Izin (I) tercatat</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Alpa & Evaluasi</p>
          <p className="font-mono text-2xl font-bold text-rose-600 tabular-nums mt-1.5">
            {classKpi.totalAbsent}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {classKpi.needsAttentionCount > 0
              ? `${classKpi.needsAttentionCount} siswa di bawah 80%`
              : 'Seluruh siswa hadir baik'}
          </p>
        </div>
      </div>

      {/* Main Panel: Monthly Recap OR Daily Input */}
      {subTab === 'daily' && isTeacherMode ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-violet-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Absensi Harian Tanggal
                </h3>
              </div>
              <select
                aria-label="Pilih tanggal absensi"
                value={selectedDay}
                onChange={(e) => {
                  setSelectedDay(e.target.value);
                  setDailyDrafts({});
                  setDailySuccessMsg(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono font-medium text-slate-900"
              >
                {daysInMonth.map((d) => (
                  <option key={d} value={d}>
                    {d} {formatMonthLabel(selectedMonth)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAllHadir}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tandai Semua Hadir
              </button>
              <button
                type="button"
                disabled={savingDaily || scopedStudents.length === 0}
                onClick={handleSaveDailySubmit}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {savingDaily ? 'Menyimpan...' : 'Simpan Absensi Tanggal Ini'}
              </button>
            </div>
          </div>

          {dailySuccessMsg && (
            <div className="px-6 py-3 bg-emerald-50 border-b border-emerald-200 text-xs font-medium text-emerald-800">
              {dailySuccessMsg}
            </div>
          )}

          {scopedStudents.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada peserta didik pada kelompok yang dipilih.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {scopedStudents.map((stu, idx) => {
                const currentStatus = getDayStatusForStudent(stu.id);
                const rec = monthRecordByStudent.get(stu.id);
                return (
                  <div
                    key={stu.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                          {idx + 1}.
                        </span>
                        {stu.fullName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        Kelompok {stu.className} · Bulan ini: {rec?.hadirDays ?? 0}H ·{' '}
                        {rec?.sickDays ?? 0}S · {rec?.permitDays ?? 0}I · {rec?.absentDays ?? 0}A
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(['H', 'S', 'I', 'A'] as AttendanceStatus[]).map((code) => {
                        const meta = ATTENDANCE_STATUS_META[code];
                        const active = currentStatus === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              setDailyDrafts((prev) => ({
                                ...prev,
                                [stu.id]: code,
                              }))
                            }
                            style={
                              active
                                ? {
                                    backgroundColor: meta.bg,
                                    color: meta.color,
                                    borderColor: meta.border,
                                  }
                                : undefined
                            }
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                              active
                                ? ''
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {meta.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Daftar Rekapitulasi Kehadiran ({filteredRecapRows.length})
              </h3>
              {isTeacherMode && (
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setEvalFilter('all')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      evalFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalFilter('attention')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      evalFilter === 'attention'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Perlu Perhatian (&lt;85%)
                  </button>
                </div>
              )}
            </div>

            {isTeacherMode && (
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa..."
                className="w-full md:w-60 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            )}
          </div>

          {filteredRecapRows.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-500 mb-4">
                {evalFilter === 'attention'
                  ? 'Tidak ada siswa dengan tingkat kehadiran di bawah 85% pada bulan ini.'
                  : 'Belum ada data kehadiran siswa untuk kelompok dan bulan yang dipilih.'}
              </p>
              {isTeacherMode && scopedStudents.length > 0 && evalFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => setSubTab('daily')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4" />
                  Mulai Input Absensi Harian
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Nama Siswa & Kelompok</th>
                    <th className="py-3 px-3 text-right">Efektif</th>
                    <th className="py-3 px-3 text-right">Hadir</th>
                    <th className="py-3 px-3 text-right">Sakit</th>
                    <th className="py-3 px-3 text-right">Izin</th>
                    <th className="py-3 px-3 text-right">Alpa</th>
                    <th className="py-3 px-5">Tingkat Kehadiran</th>
                    <th className="py-3 px-4">Evaluasi</th>
                    {isTeacherMode && <th className="py-3 px-6 text-right">Ubah</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecapRows.map((row) => {
                    const evalInfo = getEvalCategory(row.ratePercent, row.hasData);
                    return (
                      <tr key={row.student.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-6">
                          <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                          <p className="text-xs text-slate-500">
                            {row.student.nickname} · Kelompok {row.student.className}
                            {row.note ? ` · ${row.note}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {row.effectiveDays}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {row.hadirDays}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-medium text-sky-700 tabular-nums">
                          {row.sickDays}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-medium text-amber-700 tabular-nums">
                          {row.permitDays}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-rose-600 tabular-nums">
                          {row.absentDays}
                        </td>
                        <td className="py-3.5 px-5 min-w-[160px]">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${row.hasData ? Math.round(row.ratePercent) : 0}%`,
                                  backgroundColor: evalInfo.color,
                                }}
                              />
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums w-12 text-right">
                              {row.hasData ? `${row.ratePercent.toFixed(0)}%` : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium" style={{ color: evalInfo.color }}>
                          {evalInfo.label}
                        </td>
                        {isTeacherMode && (
                          <td className="py-3.5 px-6 text-right">
                            <button
                              type="button"
                              onClick={() => openEditSummaryModal(row.student, row.record)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-50 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Atur
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Multi-month Attendance Trend Section */}
      {monthlyTrend.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Tren Tingkat Kehadiran Antar Bulan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan persentase kehadiran kelas dari bulan ke bulan untuk evaluasi berkala.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {monthlyTrend.length} bulan terdata
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {monthlyTrend.map((m) => {
              const color = m.rate >= 90 ? '#059669' : m.rate >= 75 ? '#0284C7' : '#DC2626';
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(m.monthKey)}
                  className={`text-left p-3.5 rounded-lg border transition-colors ${
                    m.monthKey === selectedMonth
                      ? 'border-violet-300 bg-violet-50/40'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-medium text-slate-600 truncate">
                    {formatMonthLabel(m.monthKey)}
                  </p>
                  <p className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
                    {m.rate.toFixed(1)}%
                  </p>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.round(m.rate)}%`, backgroundColor: color }}
                    />
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 mt-2 tabular-nums">
                    {m.hadir}H · {m.sickPermit}S/I · {m.absent}A
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Direct Edit Monthly Summary */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSummarySubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Rekap Absensi {formatMonthLabel(selectedMonth)}
                </p>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {editingRow.student.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Tutup modal absensi"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Hari Efektif Belajar (maks. 31)
                </label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={editEffective}
                  onChange={(e) => setEditEffective(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-700 mb-1">Hadir (hari)</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={editHadir}
                  onChange={(e) => setEditHadir(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-700 mb-1">Sakit (hari)</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={editSick}
                  onChange={(e) => setEditSick(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-amber-700 mb-1">Izin (hari)</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={editPermit}
                  onChange={(e) => setEditPermit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-rose-600 mb-1">Tanpa Keterangan</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={editAbsent}
                  onChange={(e) => setEditAbsent(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Catatan Evaluasi Kehadiran (opsional)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Mis. Sempat sakit demam minggu ke-2, sudah kembali aktif..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingSummary}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
              >
                {savingSummary ? 'Menyimpan...' : 'Simpan Rekap'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
