import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'teacher' | 'parent';
export type DevelopmentalLevel = 'BB' | 'MB' | 'BSH' | 'BSB';
export type ReportStatus = 'draft' | 'published';
export type NotificationType = 'assessment_new' | 'report_published' | 'parent_reflection';
export type AttendanceStatus = 'H' | 'S' | 'I' | 'A';
export type LearningNoteCategory = 'agama' | 'jati_diri' | 'literasi_stem';

export const SCHOOL_IDENTITY = {
  name: 'BKB PAUD Pelangi Bangsa',
  fullTitle: 'BKB PAUD PELANGI BANGSA RW. 013',
  addressLine1: 'Jl. Kebun Anggrek II RT 007 RW 013 Taman Buaran Indah IV',
  addressLine2: 'Kel. Penggilingan, Kec. Cakung Jakarta Timur 13940',
  email: 'paudpelangibangsacakung@gmail.com',
  npsn: '69821076',
  accreditation: 'B',
  principalName: 'Dra. R. Dewi Rini Syariefah',
  principalNuptk: '2538-7456-4721-0062',
  city: 'Jakarta',
} as const;

export const LEVEL_META: Record<
  DevelopmentalLevel,
  { score: number; label: string; shortLabel: string; description: string; color: string; bg: string; border: string }
> = {
  BB: {
    score: 1,
    label: 'Belum Berkembang',
    shortLabel: 'BB',
    description: 'Anak memerlukan bimbingan langsung dari pendidik.',
    color: '#DC2626',
    bg: '#FEF2F2',
    border: '#FECACA',
  },
  MB: {
    score: 2,
    label: 'Mulai Berkembang',
    shortLabel: 'MB',
    description: 'Anak mulai mencoba kegiatan dengan arahan ringan.',
    color: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
  },
  BSH: {
    score: 3,
    label: 'Berkembang Sesuai Harapan',
    shortLabel: 'BSH',
    description: 'Anak mampu melakukan kegiatan secara mandiri sesuai tahap usia.',
    color: '#0284C7',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
  BSB: {
    score: 4,
    label: 'Berkembang Sangat Baik',
    shortLabel: 'BSB',
    description: 'Anak melampaui capaian usia dan konsisten dalam pembiasaan.',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
};

export function scoreToLevel(score: number): DevelopmentalLevel {
  if (score >= 3.5) return 'BSB';
  if (score >= 2.5) return 'BSH';
  if (score >= 1.5) return 'MB';
  return 'BB';
}

export function levelToScore(level: DevelopmentalLevel): number {
  return LEVEL_META[level].score;
}

export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  ID_MAX: 128,
  EMAIL_MAX: 150,
  DISPLAY_NAME_MAX: 120,
  CLASS_NAME_MAX: 80,
  SCHOOL_NAME_MAX: 120,
  ACADEMIC_YEAR_MAX: 30,
  NUPTK_MAX: 40,
  NICKNAME_MAX: 60,
  AGE_LABEL_MAX: 40,
  PERIOD_LABEL_MAX: 40,
  NOTE_MAX: 500,
  NARRATIVE_MAX: 4000,
  SUMMARY_MAX: 1500,
  REFLECTION_MAX: 2500,
  NOTIFICATION_TITLE_MAX: 150,
  NOTIFICATION_MESSAGE_MAX: 600,
  HEIGHT_MIN: 50,
  HEIGHT_MAX: 200,
  WEIGHT_MIN: 5,
  WEIGHT_MAX: 100,
  SCORE_MIN: 1,
  SCORE_MAX: 4,
  ATTENDANCE_MAX: 200,
  MONTHLY_DAYS_MAX: 31,
  DAILY_LOG_MAX: 200,
  ATTENDANCE_NOTE_MAX: 300,
  ACTIVITY_TITLE_MAX: 120,
  OBSERVATION_MAX: 1000,
  MONTH_KEY_PATTERN: /^\d{4}-\d{2}$/,
} as const;

export function sanitizeString(val: string, maxLength: number): string {
  return val.trim().slice(0, maxLength);
}

export function clampNumber(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const CLASS_LEVELS = [
  {
    id: 'cls_bintang_2025',
    name: 'Bintang',
    levelOrder: 1,
    levelLabel: 'Level 1 (Awal)',
    defaultAgeLabel: '3 – 4 tahun',
    description: 'Kelompok tingkat awal untuk stimulasi kemandirian dasar, doa harian, dan motorik.',
  },
  {
    id: 'cls_bulan_2025',
    name: 'Bulan',
    levelOrder: 2,
    levelLabel: 'Level 2 (Menengah)',
    defaultAgeLabel: '4 – 5 tahun',
    description: 'Kelompok tingkat menengah untuk penguatan jati diri, pramembaca, dan eksplorasi sains.',
  },
  {
    id: 'cls_matahari_2025',
    name: 'Matahari',
    levelOrder: 3,
    levelLabel: 'Level 3 (Lanjutan)',
    defaultAgeLabel: '5 – 6 tahun',
    description: 'Kelompok tingkat tertinggi persiapan jenjang sekolah dasar dan literasi lanjut.',
  },
] as const;

export const MAX_TEACHERS_PER_GROUP = 3;

export interface TeacherProfile {
  uid: string;
  name: string;
  nuptk: string;
  roleTitle: string;
  inviteCode: string;
  assignedClassId: string;
  assignedClassName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherInvite {
  code: string;
  email: string;
  name: string;
  nuptk: string;
  assignedClassId: string;
  assignedClassName: string;
  used: boolean;
  createdByUid: string;
  createdAt?: Timestamp;
}

export interface ClassGroup {
  id: string;
  name: string;
  levelOrder?: number;
  schoolName: string;
  academicYear: string;
  semester: '1' | '2';
  teacherUid: string;
  teacherName: string;
  teacherNuptk: string;
  teacherNames?: string[];
  teacherEmails?: string[];
  teacherUids?: string[];
  principalName: string;
  principalNuptk: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  classId: string;
  className: string;
  teacherUid: string;
  fullName: string;
  nickname: string;
  ageLabel: string;
  heightCm: number;
  weightKg: number;
  parentName: string;
  parentEmail: string;
  parentUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssessmentPoint {
  id: string;
  studentId: string;
  classId: string;
  teacherUid: string;
  parentEmail: string;
  parentUid: string;
  periodLabel: string;
  recordedDate: string;
  semester: '1' | '2';
  agamaScore: number;
  jatiDiriScore: number;
  literasiStemScore: number;
  heightCm: number;
  weightKg: number;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReportCard {
  id: string;
  studentId: string;
  classId: string;
  teacherUid: string;
  parentEmail: string;
  parentUid: string;
  schoolName: string;
  className: string;
  studentName: string;
  ageLabel: string;
  semesterLabel: string;
  semester: '1' | '2';
  academicYear: string;
  heightCm: number;
  weightKg: number;
  teacherName: string;
  teacherNuptk: string;
  principalName: string;
  principalNuptk: string;
  reportCity: string;
  reportDate: string;
  agamaNarrative: string;
  agamaSummary: string;
  agamaLevel: DevelopmentalLevel;
  jatiDiriNarrative: string;
  jatiDiriSummary: string;
  jatiDiriLevel: DevelopmentalLevel;
  literasiNarrative: string;
  literasiSummary: string;
  literasiLevel: DevelopmentalLevel;
  teacherReflection: string;
  parentReflection: string;
  parentSignerName: string;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  status: ReportStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  studentId: string;
  studentName: string;
  teacherUid: string;
  recipientEmail: string;
  recipientRole: 'parent' | 'teacher';
  type: NotificationType;
  title: string;
  message: string;
  relatedId: string;
  isRead: boolean;
  createdByUid: string;
  createdAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  teacherUid: string;
  parentEmail: string;
  parentUid: string;
  monthKey: string;
  effectiveDays: number;
  hadirDays: number;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  dailyLog: string;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { code: AttendanceStatus; label: string; shortLabel: string; color: string; bg: string; border: string }
> = {
  H: {
    code: 'H',
    label: 'Hadir',
    shortLabel: 'Hadir',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
  S: {
    code: 'S',
    label: 'Sakit',
    shortLabel: 'Sakit',
    color: '#0284C7',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
  I: {
    code: 'I',
    label: 'Izin',
    shortLabel: 'Izin',
    color: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
  },
  A: {
    code: 'A',
    label: 'Tanpa Keterangan',
    shortLabel: 'Alpa',
    color: '#DC2626',
    bg: '#FEF2F2',
    border: '#FECACA',
  },
};

export function parseDailyLog(dailyLog: string): Record<string, AttendanceStatus> {
  const map: Record<string, AttendanceStatus> = {};
  if (!dailyLog) return map;
  for (const token of dailyLog.split(',')) {
    const [dayRaw, codeRaw] = token.trim().split(':');
    if (
      dayRaw &&
      /^\d{2}$/.test(dayRaw) &&
      (codeRaw === 'H' || codeRaw === 'S' || codeRaw === 'I' || codeRaw === 'A')
    ) {
      map[dayRaw] = codeRaw;
    }
  }
  return map;
}

export function serializeDailyLog(map: Record<string, AttendanceStatus>): string {
  return Object.keys(map)
    .filter((d) => /^\d{2}$/.test(d))
    .sort()
    .map((d) => `${d}:${map[d]}`)
    .join(',')
    .slice(0, SCHEMA_LIMITS.DAILY_LOG_MAX);
}

export function countFromDailyMap(map: Record<string, AttendanceStatus>): {
  hadirDays: number;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  totalRecorded: number;
} {
  let hadirDays = 0;
  let sickDays = 0;
  let permitDays = 0;
  let absentDays = 0;
  for (const status of Object.values(map)) {
    if (status === 'H') hadirDays += 1;
    else if (status === 'S') sickDays += 1;
    else if (status === 'I') permitDays += 1;
    else if (status === 'A') absentDays += 1;
  }
  return {
    hadirDays,
    sickDays,
    permitDays,
    absentDays,
    totalRecorded: hadirDays + sickDays + permitDays + absentDays,
  };
}

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [yearStr, monthStr] = monthKey.split('-');
  const monthNames = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const mIdx = Number(monthStr) - 1;
  return `${monthNames[mIdx] || monthStr} ${yearStr}`;
}

export interface DailyLearningNote {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  teacherUid: string;
  teacherName: string;
  parentEmail: string;
  parentUid: string;
  observedDate: string;
  semester: '1' | '2';
  category: LearningNoteCategory;
  level: DevelopmentalLevel;
  activityTitle: string;
  observation: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const LEARNING_CATEGORY_META: Record<
  LearningNoteCategory,
  { id: LearningNoteCategory; indexLabel: string; label: string; shortLabel: string; color: string; bg: string; border: string }
> = {
  agama: {
    id: 'agama',
    indexLabel: '01',
    label: 'Nilai Agama dan Budi Pekerti',
    shortLabel: 'Agama & Budi Pekerti',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
  jati_diri: {
    id: 'jati_diri',
    indexLabel: '02',
    label: 'Jati Diri',
    shortLabel: 'Jati Diri',
    color: '#7C3AED',
    bg: '#F5F3FF',
    border: '#DDD6FE',
  },
  literasi_stem: {
    id: 'literasi_stem',
    indexLabel: '03',
    label: 'Dasar-dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni',
    shortLabel: 'Literasi & STEAM',
    color: '#0284C7',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
};


