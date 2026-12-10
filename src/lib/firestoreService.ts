import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CLASS_LEVELS,
  clampNumber,
  countFromDailyMap,
  makeSafeId,
  MAX_TEACHERS_PER_GROUP,
  parseDailyLog,
  sanitizeString,
  SCHEMA_LIMITS,
  SCHOOL_IDENTITY,
  scoreToLevel,
  serializeDailyLog,
  type AssessmentPoint,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassGroup,
  type DailyLearningNote,
  type DevelopmentalLevel,
  type LearningNoteCategory,
  type NotificationItem,
  type ReportCard,
  type Student,
  type TeacherInvite,
  type TeacherProfile,
  type UserProfile,
} from '../types/raport';

export function resolveClassLevelOrder(name: string, explicitOrder?: number): number {
  if (typeof explicitOrder === 'number' && !Number.isNaN(explicitOrder) && explicitOrder >= 1 && explicitOrder <= 10) {
    return explicitOrder;
  }
  const lower = name.trim().toLowerCase();
  const preset = CLASS_LEVELS.find((l) => l.name.toLowerCase() === lower);
  return preset ? preset.levelOrder : 99;
}

export function sortClassesByLevel(list: ClassGroup[]): ClassGroup[] {
  return [...list].sort((a, b) => {
    const orderDiff = resolveClassLevelOrder(a.name, a.levelOrder) - resolveClassLevelOrder(b.name, b.levelOrder);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  isAdminUser: boolean
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanEmail = sanitizeString(email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
    const cleanName = sanitizeString(displayName || cleanEmail.split('@')[0], SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    const payload = {
      uid,
      email: cleanEmail,
      displayName: cleanName,
      role: isAdminUser ? ('admin' as const) : ('parent' as const),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid,
      email: cleanEmail,
      displayName: cleanName,
      role: payload.role,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTeacherProfile(uid: string): Promise<TeacherProfile | null> {
  const path = `teachers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'teachers', uid));
    return snap.exists() ? (snap.data() as TeacherProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchClasses(isAdminUser = false): Promise<ClassGroup[]> {
  const path = 'classes';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('schoolName', '==', SCHOOL_IDENTITY.name), limit(50));
    const snap = await getDocs(q);
    return sortClassesByLevel(snap.docs.map((d) => d.data() as ClassGroup));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClassGroup(
  uid: string,
  input: Omit<ClassGroup, 'id' | 'teacherUid' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeSafeId('cls');
  const path = `classes/${id}`;
  try {
    const ref = doc(db, 'classes', id);
    const cleanName = sanitizeString(input.name, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok Belajar';
    const levelOrder = clampNumber(
      resolveClassLevelOrder(cleanName, input.levelOrder),
      1,
      10
    );
    const rawNames = (input.teacherNames || [])
      .map((n) => sanitizeString(n, SCHEMA_LIMITS.DISPLAY_NAME_MAX))
      .filter(Boolean)
      .slice(0, MAX_TEACHERS_PER_GROUP);
    const primaryTeacherName =
      rawNames[0] ||
      sanitizeString(input.teacherName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) ||
      'Guru Kelas';
    const cleanTeacherNames = rawNames.length > 0 ? rawNames : [primaryTeacherName];
    const cleanTeacherEmails = (input.teacherEmails || [])
      .map((e) => sanitizeString(e.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX))
      .filter(Boolean)
      .slice(0, MAX_TEACHERS_PER_GROUP);
    const cleanTeacherUids = (input.teacherUids || [])
      .map((u) => sanitizeString(u, SCHEMA_LIMITS.ID_MAX))
      .filter(Boolean)
      .slice(0, MAX_TEACHERS_PER_GROUP);

    const cleanData = {
      name: cleanName,
      levelOrder,
      schoolName: sanitizeString(input.schoolName, SCHEMA_LIMITS.SCHOOL_NAME_MAX) || SCHOOL_IDENTITY.name,
      academicYear: sanitizeString(input.academicYear, SCHEMA_LIMITS.ACADEMIC_YEAR_MAX) || '2025 – 2026',
      semester: input.semester === '1' ? ('1' as const) : ('2' as const),
      teacherName: primaryTeacherName,
      teacherNuptk: sanitizeString(input.teacherNuptk, SCHEMA_LIMITS.NUPTK_MAX),
      teacherNames: cleanTeacherNames,
      teacherEmails: cleanTeacherEmails,
      teacherUids: cleanTeacherUids,
      principalName: sanitizeString(input.principalName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || SCHOOL_IDENTITY.principalName,
      principalNuptk: sanitizeString(input.principalNuptk, SCHEMA_LIMITS.NUPTK_MAX),
    };
    if (existingId) {
      await updateDoc(ref, {
        ...cleanData,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        teacherUid: uid,
        ...cleanData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function ensureAllThreeLevelGroups(uid: string, isAdminUser = false): Promise<void> {
  const path = 'classes';
  try {
    const existingList = await fetchClasses(isAdminUser);
    const defaultTeachersByLevel: Record<string, string[]> = {
      Bintang: ['Guru 1 Kelompok Bintang', 'Guru 2 Kelompok Bintang', 'Guru 3 Kelompok Bintang'],
      Bulan: ['Mariani Hustanti, S.E.', 'Guru 2 Kelompok Bulan', 'Guru 3 Kelompok Bulan'],
      Matahari: ['Guru 1 Kelompok Matahari', 'Guru 2 Kelompok Matahari', 'Guru 3 Kelompok Matahari'],
    };

    for (const preset of CLASS_LEVELS) {
      const existing = existingList.find(
        (c) => c.id === preset.id || c.name.trim().toLowerCase() === preset.name.toLowerCase()
      );
      if (!existing) {
        const names = defaultTeachersByLevel[preset.name] || [`Guru 1 Kelompok ${preset.name}`];
        await setDoc(doc(db, 'classes', preset.id), {
          id: preset.id,
          name: preset.name,
          levelOrder: preset.levelOrder,
          schoolName: SCHOOL_IDENTITY.name,
          academicYear: '2025 – 2026',
          semester: '2',
          teacherUid: uid,
          teacherName: names[0],
          teacherNuptk: '-',
          teacherNames: names,
          teacherEmails: [],
          teacherUids: [],
          principalName: SCHOOL_IDENTITY.principalName,
          principalNuptk: SCHOOL_IDENTITY.principalNuptk,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (
        typeof existing.levelOrder !== 'number' ||
        !Array.isArray(existing.teacherNames) ||
        !Array.isArray(existing.teacherEmails) ||
        !Array.isArray(existing.teacherUids)
      ) {
        await updateDoc(doc(db, 'classes', existing.id), {
          name: existing.name,
          levelOrder: preset.levelOrder,
          schoolName: existing.schoolName || SCHOOL_IDENTITY.name,
          academicYear: existing.academicYear || '2025 – 2026',
          semester: existing.semester === '1' ? '1' : '2',
          teacherName: existing.teacherName || 'Mariani Hustanti, S.E.',
          teacherNuptk: existing.teacherNuptk ?? '-',
          teacherNames:
            Array.isArray(existing.teacherNames) && existing.teacherNames.length > 0
              ? existing.teacherNames.slice(0, MAX_TEACHERS_PER_GROUP)
              : [existing.teacherName || 'Mariani Hustanti, S.E.'],
          teacherEmails: Array.isArray(existing.teacherEmails)
            ? existing.teacherEmails.slice(0, MAX_TEACHERS_PER_GROUP)
            : [],
          teacherUids: Array.isArray(existing.teacherUids)
            ? existing.teacherUids.slice(0, MAX_TEACHERS_PER_GROUP)
            : [],
          principalName: existing.principalName || SCHOOL_IDENTITY.principalName,
          principalNuptk: existing.principalNuptk || SCHOOL_IDENTITY.principalNuptk,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeClassGroup(classId: string): Promise<void> {
  const path = `classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchStudentsForTeacher(
  uid: string,
  isAdminUser: boolean,
  assignedClassId?: string
): Promise<Student[]> {
  const path = 'students';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(150))
      : assignedClassId
        ? query(collection(db, path), where('classId', '==', assignedClassId), limit(100))
        : query(collection(db, path), where('teacherUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Student).sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudentsForParent(email: string, uid: string): Promise<Student[]> {
  const path = 'students';
  try {
    const cleanEmail = email.trim().toLowerCase();
    const byEmailQ = query(collection(db, path), where('parentEmail', '==', cleanEmail), limit(20));
    const snap = await getDocs(byEmailQ);
    const results = snap.docs.map((d) => d.data() as Student);
    for (const stu of results) {
      if (!stu.parentUid) {
        try {
          await updateDoc(doc(db, 'students', stu.id), {
            parentUid: uid,
            updatedAt: serverTimestamp(),
          });
          stu.parentUid = uid;
        } catch {
          // ignore silent bind race
        }
      }
    }
    return results.sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudent(
  uid: string,
  input: Omit<Student, 'id' | 'teacherUid' | 'parentUid' | 'createdAt' | 'updatedAt'>,
  existingStudent?: Student
): Promise<string> {
  const id = existingStudent?.id || makeSafeId('stu');
  const path = `students/${id}`;
  try {
    const ref = doc(db, 'students', id);
    const cleanEmail = sanitizeString(input.parentEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
    const cleanData = {
      classId: input.classId,
      className: sanitizeString(input.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok Belajar',
      fullName: sanitizeString(input.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Siswa',
      nickname: sanitizeString(input.nickname, SCHEMA_LIMITS.NICKNAME_MAX) || 'Siswa',
      ageLabel: sanitizeString(input.ageLabel, SCHEMA_LIMITS.AGE_LABEL_MAX) || '4 – 5 tahun',
      heightCm: clampNumber(Number(input.heightCm), SCHEMA_LIMITS.HEIGHT_MIN, SCHEMA_LIMITS.HEIGHT_MAX),
      weightKg: clampNumber(Number(input.weightKg), SCHEMA_LIMITS.WEIGHT_MIN, SCHEMA_LIMITS.WEIGHT_MAX),
      parentName: sanitizeString(input.parentName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Orang Tua / Wali',
      parentEmail: cleanEmail,
      parentUid: existingStudent && existingStudent.parentEmail === cleanEmail ? existingStudent.parentUid : '',
    };
    if (existingStudent) {
      await updateDoc(ref, {
        ...cleanData,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        teacherUid: uid,
        ...cleanData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingStudent ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeStudent(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAssessmentsForTeacher(
  uid: string,
  isAdminUser: boolean,
  assignedClassId?: string
): Promise<AssessmentPoint[]> {
  const path = 'assessments';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(300))
      : assignedClassId
        ? query(collection(db, path), where('classId', '==', assignedClassId), limit(250))
        : query(collection(db, path), where('teacherUid', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AssessmentPoint)
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAssessmentsForParent(email: string): Promise<AssessmentPoint[]> {
  const path = 'assessments';
  try {
    const cleanEmail = email.trim().toLowerCase();
    const q = query(collection(db, path), where('parentEmail', '==', cleanEmail), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AssessmentPoint)
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAssessmentWithNotification(
  uid: string,
  student: Student,
  input: {
    periodLabel: string;
    recordedDate: string;
    semester: '1' | '2';
    agamaScore: number;
    jatiDiriScore: number;
    literasiStemScore: number;
    heightCm: number;
    weightKg: number;
    note: string;
  }
): Promise<string> {
  const id = makeSafeId('ass');
  const notifId = makeSafeId('ntf');
  const path = `assessments/${id}`;
  try {
    const batch = writeBatch(db);
    const agamaScore = clampNumber(input.agamaScore, SCHEMA_LIMITS.SCORE_MIN, SCHEMA_LIMITS.SCORE_MAX);
    const jatiDiriScore = clampNumber(input.jatiDiriScore, SCHEMA_LIMITS.SCORE_MIN, SCHEMA_LIMITS.SCORE_MAX);
    const literasiStemScore = clampNumber(input.literasiStemScore, SCHEMA_LIMITS.SCORE_MIN, SCHEMA_LIMITS.SCORE_MAX);
    const heightCm = clampNumber(input.heightCm, SCHEMA_LIMITS.HEIGHT_MIN, SCHEMA_LIMITS.HEIGHT_MAX);
    const weightKg = clampNumber(input.weightKg, SCHEMA_LIMITS.WEIGHT_MIN, SCHEMA_LIMITS.WEIGHT_MAX);
    const periodLabel = sanitizeString(input.periodLabel, SCHEMA_LIMITS.PERIOD_LABEL_MAX) || 'Periode Baru';
    const recordedDate = SCHEMA_LIMITS.DATE_PATTERN.test(input.recordedDate)
      ? input.recordedDate
      : new Date().toISOString().slice(0, 10);

    batch.set(doc(db, 'assessments', id), {
      id,
      studentId: student.id,
      classId: student.classId,
      teacherUid: uid,
      parentEmail: student.parentEmail,
      parentUid: student.parentUid,
      periodLabel,
      recordedDate,
      semester: input.semester === '1' ? '1' : '2',
      agamaScore,
      jatiDiriScore,
      literasiStemScore,
      heightCm,
      weightKg,
      note: sanitizeString(input.note, SCHEMA_LIMITS.NOTE_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const avg = ((agamaScore + jatiDiriScore + literasiStemScore) / 3).toFixed(1);
    const levelLabel = scoreToLevel(Number(avg));
    if (student.parentEmail) {
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        studentId: student.id,
        studentName: student.fullName,
        teacherUid: uid,
        recipientEmail: student.parentEmail,
        recipientRole: 'parent',
        type: 'assessment_new',
        title: sanitizeString(`Nilai Terbaru: ${student.nickname} (${periodLabel})`, SCHEMA_LIMITS.NOTIFICATION_TITLE_MAX),
        message: sanitizeString(
          `Penilaian perkembangan periode ${periodLabel} telah dicatat dengan capaian rata-rata ${levelLabel} (${avg}/4.0).`,
          SCHEMA_LIMITS.NOTIFICATION_MESSAGE_MAX
        ),
        relatedId: id,
        isRead: false,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAssessmentPoint(assessmentId: string): Promise<void> {
  const path = `assessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, 'assessments', assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchReportsForTeacher(
  uid: string,
  isAdminUser: boolean,
  assignedClassId?: string
): Promise<ReportCard[]> {
  const path = 'reports';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(200))
      : assignedClassId
        ? query(collection(db, path), where('classId', '==', assignedClassId), limit(150))
        : query(collection(db, path), where('teacherUid', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReportCard);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedReportsForParent(email: string): Promise<ReportCard[]> {
  const path = 'reports';
  try {
    const cleanEmail = email.trim().toLowerCase();
    const q = query(
      collection(db, path),
      where('parentEmail', '==', cleanEmail),
      where('status', '==', 'published'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReportCard);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveReportCard(
  uid: string,
  student: Student,
  input: Omit<ReportCard, 'id' | 'studentId' | 'classId' | 'teacherUid' | 'parentEmail' | 'parentUid' | 'createdAt' | 'updatedAt'>,
  existingReport?: ReportCard,
  notifyParent = false
): Promise<string> {
  const id = existingReport?.id || makeSafeId('rep');
  const path = `reports/${id}`;
  try {
    const cleanData = {
      parentEmail: student.parentEmail,
      parentUid: student.parentUid,
      schoolName: sanitizeString(input.schoolName, SCHEMA_LIMITS.SCHOOL_NAME_MAX) || SCHOOL_IDENTITY.name,
      className: sanitizeString(input.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || student.className,
      studentName: sanitizeString(input.studentName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || student.fullName,
      ageLabel: sanitizeString(input.ageLabel, SCHEMA_LIMITS.AGE_LABEL_MAX) || student.ageLabel,
      semesterLabel: sanitizeString(input.semesterLabel, 60) || '2 (Dua) / 2025 – 2026',
      semester: input.semester === '1' ? ('1' as const) : ('2' as const),
      academicYear: sanitizeString(input.academicYear, SCHEMA_LIMITS.ACADEMIC_YEAR_MAX) || '2025 – 2026',
      heightCm: clampNumber(Number(input.heightCm), SCHEMA_LIMITS.HEIGHT_MIN, SCHEMA_LIMITS.HEIGHT_MAX),
      weightKg: clampNumber(Number(input.weightKg), SCHEMA_LIMITS.WEIGHT_MIN, SCHEMA_LIMITS.WEIGHT_MAX),
      teacherName: sanitizeString(input.teacherName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Guru Kelas',
      teacherNuptk: sanitizeString(input.teacherNuptk, SCHEMA_LIMITS.NUPTK_MAX),
      principalName: sanitizeString(input.principalName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || SCHOOL_IDENTITY.principalName,
      principalNuptk: sanitizeString(input.principalNuptk, SCHEMA_LIMITS.NUPTK_MAX),
      reportCity: sanitizeString(input.reportCity, 60) || SCHOOL_IDENTITY.city,
      reportDate: sanitizeString(input.reportDate, 60) || '26 Juni 2026',
      agamaNarrative: sanitizeString(input.agamaNarrative, SCHEMA_LIMITS.NARRATIVE_MAX),
      agamaSummary: sanitizeString(input.agamaSummary, SCHEMA_LIMITS.SUMMARY_MAX),
      agamaLevel: input.agamaLevel,
      jatiDiriNarrative: sanitizeString(input.jatiDiriNarrative, SCHEMA_LIMITS.NARRATIVE_MAX),
      jatiDiriSummary: sanitizeString(input.jatiDiriSummary, SCHEMA_LIMITS.SUMMARY_MAX),
      jatiDiriLevel: input.jatiDiriLevel,
      literasiNarrative: sanitizeString(input.literasiNarrative, SCHEMA_LIMITS.NARRATIVE_MAX),
      literasiSummary: sanitizeString(input.literasiSummary, SCHEMA_LIMITS.SUMMARY_MAX),
      literasiLevel: input.literasiLevel,
      teacherReflection: sanitizeString(input.teacherReflection, SCHEMA_LIMITS.REFLECTION_MAX),
      sickDays: clampNumber(Number(input.sickDays), 0, SCHEMA_LIMITS.ATTENDANCE_MAX),
      permitDays: clampNumber(Number(input.permitDays), 0, SCHEMA_LIMITS.ATTENDANCE_MAX),
      absentDays: clampNumber(Number(input.absentDays), 0, SCHEMA_LIMITS.ATTENDANCE_MAX),
      status: input.status === 'published' ? ('published' as const) : ('draft' as const),
    };

    const batch = writeBatch(db);
    const ref = doc(db, 'reports', id);
    if (existingReport) {
      batch.update(ref, {
        ...cleanData,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        id,
        studentId: student.id,
        classId: student.classId,
        teacherUid: uid,
        ...cleanData,
        parentReflection: sanitizeString(input.parentReflection, SCHEMA_LIMITS.REFLECTION_MAX),
        parentSignerName: sanitizeString(input.parentSignerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (notifyParent && cleanData.status === 'published' && student.parentEmail) {
      const notifId = makeSafeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        studentId: student.id,
        studentName: student.fullName,
        teacherUid: uid,
        recipientEmail: student.parentEmail,
        recipientRole: 'parent',
        type: 'report_published',
        title: sanitizeString(
          `Raport Semester ${cleanData.semester} Terbit: ${student.nickname}`,
          SCHEMA_LIMITS.NOTIFICATION_TITLE_MAX
        ),
        message: sanitizeString(
          `Raport ${cleanData.semesterLabel} untuk ananda ${student.fullName} telah diterbitkan oleh ${cleanData.teacherName}. Silakan tinjau capaian dan isi refleksi orang tua.`,
          SCHEMA_LIMITS.NOTIFICATION_MESSAGE_MAX
        ),
        relatedId: id,
        isRead: false,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, existingReport ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function submitParentReflection(
  uid: string,
  report: ReportCard,
  parentReflection: string,
  parentSignerName: string
): Promise<void> {
  const path = `reports/${report.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'reports', report.id), {
      parentReflection: sanitizeString(parentReflection, SCHEMA_LIMITS.REFLECTION_MAX),
      parentSignerName: sanitizeString(parentSignerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      updatedAt: serverTimestamp(),
    });

    const notifId = makeSafeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      studentId: report.studentId,
      studentName: report.studentName,
      teacherUid: report.teacherUid,
      recipientEmail: '',
      recipientRole: 'teacher',
      type: 'parent_reflection',
      title: sanitizeString(`Refleksi Orang Tua: ${report.studentName}`, SCHEMA_LIMITS.NOTIFICATION_TITLE_MAX),
      message: sanitizeString(
        `${parentSignerName || 'Wali Murid'} telah mengisi Refleksi Orang Tua pada raport ${report.semesterLabel}.`,
        SCHEMA_LIMITS.NOTIFICATION_MESSAGE_MAX
      ),
      relatedId: report.id,
      isRead: false,
      createdByUid: uid,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTeachersList(
  uid?: string,
  isAdminUser = false,
  assignedClassId?: string
): Promise<TeacherProfile[]> {
  const path = 'teachers';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(50))
      : assignedClassId
        ? query(collection(db, path), where('assignedClassId', '==', assignedClassId), limit(10))
        : uid
          ? query(collection(db, path), where('uid', '==', uid), limit(5))
          : query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeacherProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateTeacherAssignment(
  teacherUid: string,
  assignedClassId: string,
  assignedClassName: string
): Promise<void> {
  const path = `teachers/${teacherUid}`;
  try {
    await updateDoc(doc(db, 'teachers', teacherUid), {
      assignedClassId: sanitizeString(assignedClassId, SCHEMA_LIMITS.ID_MAX),
      assignedClassName: sanitizeString(assignedClassName, SCHEMA_LIMITS.CLASS_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTeacherInvites(email?: string): Promise<TeacherInvite[]> {
  const path = 'teacherInvites';
  try {
    const q = email
      ? query(collection(db, path), where('email', '==', email.trim().toLowerCase()), limit(20))
      : query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TeacherInvite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeacherInvite(
  adminUid: string,
  input: {
    email: string;
    name: string;
    nuptk: string;
    assignedClassId: string;
    assignedClassName: string;
  }
): Promise<string> {
  const code = `GURU_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const path = `teacherInvites/${code}`;
  try {
    const [existingTeachers, allInvites] = await Promise.all([
      fetchTeachersList(adminUid, true),
      fetchTeacherInvites(),
    ]);
    const activeTeachersInGroup = existingTeachers.filter(
      (t) => t.assignedClassId === input.assignedClassId
    ).length;
    const pendingInvitesInGroup = allInvites.filter(
      (inv) => !inv.used && inv.assignedClassId === input.assignedClassId
    ).length;

    if (activeTeachersInGroup + pendingInvitesInGroup >= MAX_TEACHERS_PER_GROUP) {
      throw new Error(
        `Kelompok ${input.assignedClassName} sudah memiliki ${MAX_TEACHERS_PER_GROUP} guru/undangan aktif (batas maksimal 3 guru per kelompok).`
      );
    }

    const cleanEmail = sanitizeString(input.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
    const cleanName = sanitizeString(input.name, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    await setDoc(doc(db, 'teacherInvites', code), {
      code,
      email: cleanEmail,
      name: cleanName,
      nuptk: sanitizeString(input.nuptk, SCHEMA_LIMITS.NUPTK_MAX),
      assignedClassId: sanitizeString(input.assignedClassId, SCHEMA_LIMITS.ID_MAX),
      assignedClassName: sanitizeString(input.assignedClassName, SCHEMA_LIMITS.CLASS_NAME_MAX),
      used: false,
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    if (error instanceof Error && error.message.includes('batas maksimal 3 guru')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function claimTeacherInvite(
  uid: string,
  invite: TeacherInvite
): Promise<void> {
  const path = `teachers/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'teacherInvites', invite.code), {
      used: true,
    });
    batch.set(doc(db, 'teachers', uid), {
      uid,
      name: sanitizeString(invite.name, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      nuptk: sanitizeString(invite.nuptk, SCHEMA_LIMITS.NUPTK_MAX),
      roleTitle: 'Guru Kelas',
      inviteCode: invite.code,
      assignedClassId: sanitizeString(invite.assignedClassId || '', SCHEMA_LIMITS.ID_MAX),
      assignedClassName: sanitizeString(invite.assignedClassName || '', SCHEMA_LIMITS.CLASS_NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAttendanceForTeacher(
  uid: string,
  isAdminUser: boolean,
  assignedClassId?: string
): Promise<AttendanceRecord[]> {
  const path = 'attendanceRecords';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(300))
      : assignedClassId
        ? query(collection(db, path), where('classId', '==', assignedClassId), limit(250))
        : query(collection(db, path), where('teacherUid', '==', uid), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAttendanceForParent(email: string): Promise<AttendanceRecord[]> {
  const path = 'attendanceRecords';
  try {
    const cleanEmail = email.trim().toLowerCase();
    const q = query(collection(db, path), where('parentEmail', '==', cleanEmail), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDailyClassAttendance(
  uid: string,
  monthKey: string,
  dayOfMonth: string,
  entries: Array<{
    student: Student;
    status: AttendanceStatus;
    existingRecord?: AttendanceRecord;
  }>,
  defaultEffectiveDays = 20
): Promise<void> {
  const cleanMonth = SCHEMA_LIMITS.MONTH_KEY_PATTERN.test(monthKey)
    ? monthKey
    : new Date().toISOString().slice(0, 7);
  const cleanDay = dayOfMonth.padStart(2, '0').slice(0, 2);
  let currentPath = 'attendanceRecords';
  try {
    const batch = writeBatch(db);
    for (const item of entries) {
      const safeStuId = item.student.id.replace(/[^a-zA-Z0-9_-]/g, '');
      const recordId = item.existingRecord?.id || `att_${safeStuId}_${cleanMonth}`.slice(0, SCHEMA_LIMITS.ID_MAX);
      currentPath = `attendanceRecords/${recordId}`;
      const ref = doc(db, 'attendanceRecords', recordId);

      const map = parseDailyLog(item.existingRecord?.dailyLog || '');
      map[cleanDay] = item.status;
      const dailyLog = serializeDailyLog(map);
      const counts = countFromDailyMap(map);
      const baseEffective = item.existingRecord?.effectiveDays ?? defaultEffectiveDays;
      const effectiveDays = clampNumber(
        Math.max(baseEffective, counts.totalRecorded),
        0,
        SCHEMA_LIMITS.MONTHLY_DAYS_MAX
      );

      if (item.existingRecord) {
        batch.update(ref, {
          studentName: sanitizeString(item.student.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Siswa',
          classId: item.student.classId,
          className: sanitizeString(item.student.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
          parentEmail: sanitizeString(item.student.parentEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
          parentUid: item.student.parentUid || '',
          effectiveDays,
          hadirDays: clampNumber(counts.hadirDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          sickDays: clampNumber(counts.sickDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          permitDays: clampNumber(counts.permitDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          absentDays: clampNumber(counts.absentDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          dailyLog,
          note: sanitizeString(item.existingRecord.note || '', SCHEMA_LIMITS.ATTENDANCE_NOTE_MAX),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          id: recordId,
          studentId: item.student.id,
          studentName: sanitizeString(item.student.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Siswa',
          classId: item.student.classId,
          className: sanitizeString(item.student.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
          teacherUid: uid,
          parentEmail: sanitizeString(item.student.parentEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
          parentUid: item.student.parentUid || '',
          monthKey: cleanMonth,
          effectiveDays,
          hadirDays: clampNumber(counts.hadirDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          sickDays: clampNumber(counts.sickDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          permitDays: clampNumber(counts.permitDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          absentDays: clampNumber(counts.absentDays, 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX),
          dailyLog,
          note: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, currentPath);
  }
}

export async function saveMonthlyAttendanceSummary(
  uid: string,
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
): Promise<string> {
  const cleanMonth = SCHEMA_LIMITS.MONTH_KEY_PATTERN.test(monthKey)
    ? monthKey
    : new Date().toISOString().slice(0, 7);
  const safeStuId = student.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const recordId = existingRecord?.id || `att_${safeStuId}_${cleanMonth}`.slice(0, SCHEMA_LIMITS.ID_MAX);
  const path = `attendanceRecords/${recordId}`;

  try {
    const hadirDays = clampNumber(Math.round(input.hadirDays), 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX);
    const sickDays = clampNumber(Math.round(input.sickDays), 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX);
    const permitDays = clampNumber(Math.round(input.permitDays), 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX);
    const absentDays = clampNumber(Math.round(input.absentDays), 0, SCHEMA_LIMITS.MONTHLY_DAYS_MAX);
    const totalDays = hadirDays + sickDays + permitDays + absentDays;
    const effectiveDays = clampNumber(
      Math.max(Math.round(input.effectiveDays), totalDays),
      0,
      SCHEMA_LIMITS.MONTHLY_DAYS_MAX
    );

    const payload = {
      studentName: sanitizeString(student.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Siswa',
      classId: student.classId,
      className: sanitizeString(student.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
      parentEmail: sanitizeString(student.parentEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      parentUid: student.parentUid || '',
      effectiveDays,
      hadirDays,
      sickDays,
      permitDays,
      absentDays,
      dailyLog: existingRecord?.dailyLog || '',
      note: sanitizeString(input.note, SCHEMA_LIMITS.ATTENDANCE_NOTE_MAX),
    };

    const ref = doc(db, 'attendanceRecords', recordId);
    if (existingRecord) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: recordId,
        studentId: student.id,
        teacherUid: uid,
        monthKey: cleanMonth,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return recordId;
  } catch (error) {
    handleFirestoreError(error, existingRecord ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchDailyNotesForTeacher(
  uid: string,
  isAdminUser: boolean,
  assignedClassId?: string
): Promise<DailyLearningNote[]> {
  const path = 'dailyNotes';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(400))
      : assignedClassId
        ? query(collection(db, path), where('classId', '==', assignedClassId), limit(300))
        : query(collection(db, path), where('teacherUid', '==', uid), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DailyLearningNote)
      .sort((a, b) => b.observedDate.localeCompare(a.observedDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDailyNotesForParent(email: string): Promise<DailyLearningNote[]> {
  const path = 'dailyNotes';
  try {
    const cleanEmail = email.trim().toLowerCase();
    const q = query(collection(db, path), where('parentEmail', '==', cleanEmail), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DailyLearningNote)
      .sort((a, b) => b.observedDate.localeCompare(a.observedDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDailyLearningNote(
  uid: string,
  teacherName: string,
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
): Promise<string> {
  const id = existingNote?.id || makeSafeId('dnote');
  const path = `dailyNotes/${id}`;
  try {
    const observedDate = SCHEMA_LIMITS.DATE_PATTERN.test(input.observedDate)
      ? input.observedDate
      : new Date().toISOString().slice(0, 10);
    const cleanPayload = {
      studentName: sanitizeString(student.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Siswa',
      classId: student.classId,
      className: sanitizeString(student.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
      teacherName: sanitizeString(teacherName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Guru Kelas',
      parentEmail: sanitizeString(student.parentEmail.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      parentUid: student.parentUid || '',
      observedDate,
      semester: input.semester === '1' ? ('1' as const) : ('2' as const),
      category: input.category,
      level: input.level,
      activityTitle:
        sanitizeString(input.activityTitle, SCHEMA_LIMITS.ACTIVITY_TITLE_MAX) || 'Kegiatan Belajar',
      observation:
        sanitizeString(input.observation, SCHEMA_LIMITS.OBSERVATION_MAX) || 'Aktif mengikuti kegiatan.',
    };

    const ref = doc(db, 'dailyNotes', id);
    if (existingNote) {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        studentId: student.id,
        teacherUid: uid,
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingNote ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeDailyLearningNote(noteId: string): Promise<void> {
  const path = `dailyNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'dailyNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

