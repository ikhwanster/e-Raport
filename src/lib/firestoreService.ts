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
  BOOTSTRAP_ADMIN_EMAIL,
  CLASS_LEVELS,
  clampNumber,
  countFromDailyMap,
  generateQrPassCode,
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
  type QrAccessPass,
  type QrPassRole,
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
      const existingProfile = snap.data() as UserProfile;
      // Ensure bootstrap admin is always strictly recorded with role 'admin'
      if (isAdminUser && existingProfile.role !== 'admin') {
        await updateDoc(ref, {
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
        return { ...existingProfile, role: 'admin' };
      }
      return existingProfile;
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

    // Automatically generate or update parent QR access pass when a valid parentEmail is provided
    if (cleanEmail && cleanEmail.includes('@') && cleanEmail.length >= 3) {
      const safeStuId = id.replace(/[^a-zA-Z0-9_-]/g, '');
      const qrPassId = `qr_par_${safeStuId}`.slice(0, SCHEMA_LIMITS.ID_MAX);
      const qrRef = doc(db, 'qrPasses', qrPassId);
      try {
        const existingQr = await getDoc(qrRef);
        const isEmailChanged = existingStudent && existingStudent.parentEmail !== cleanEmail;
        if (!existingQr.exists()) {
          await setDoc(qrRef, {
            id: qrPassId,
            passCode: generateQrPassCode('parent'),
            targetRole: 'parent',
            email: cleanEmail,
            fullName: cleanData.parentName,
            studentId: id,
            studentName: cleanData.fullName,
            classId: cleanData.classId,
            className: cleanData.className,
            inviteCode: '',
            status: 'active',
            createdByUid: uid,
            claimedByUid: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (isEmailChanged) {
          // Revoke the previous parent's QR pass and issue a fresh one with a new ID
          const prevData = existingQr.data() as QrAccessPass;
          if (prevData.status !== 'revoked') {
            await updateDoc(qrRef, { status: 'revoked', updatedAt: serverTimestamp() });
          }
          const replacementId = makeSafeId('qr_par');
          await setDoc(doc(db, 'qrPasses', replacementId), {
            id: replacementId,
            passCode: generateQrPassCode('parent'),
            targetRole: 'parent',
            email: cleanEmail,
            fullName: cleanData.parentName,
            studentId: id,
            studentName: cleanData.fullName,
            classId: cleanData.classId,
            className: cleanData.className,
            inviteCode: '',
            status: 'active',
            createdByUid: uid,
            claimedByUid: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(qrRef, {
            fullName: cleanData.parentName,
            studentName: cleanData.fullName,
            classId: cleanData.classId,
            className: cleanData.className,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Keep student creation resilient even if secondary QR sync encounters an existing immutable doc
      }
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
  },
  initialQrStatus: 'pending' | 'active' = 'active'
): Promise<string> {
  const cleanEmailInput = input.email.trim().toLowerCase();
  if (cleanEmailInput === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Akun Admin utama (ikhwanster@gmail.com) tidak dapat ditambahkan sebagai Guru Kelas.');
  }
  const code = `GURU_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const path = `teacherInvites/${code}`;
  try {
    const [existingTeachers, allInvites] = await Promise.all([
      fetchTeachersList(adminUid, true),
      fetchTeacherInvites(),
    ]);
    const activeTeachersInGroup = existingTeachers.filter(
      (t) => t.uid !== adminUid && t.assignedClassId === input.assignedClassId
    ).length;
    const pendingInvitesInGroup = allInvites.filter(
      (inv) => !inv.used && inv.assignedClassId === input.assignedClassId
    ).length;

    if (activeTeachersInGroup + pendingInvitesInGroup >= MAX_TEACHERS_PER_GROUP) {
      throw new Error(
        `Kelompok ${input.assignedClassName} sudah memiliki ${MAX_TEACHERS_PER_GROUP} guru/undangan aktif (batas maksimal 3 guru per kelompok).`
      );
    }

    const cleanEmail = sanitizeString(cleanEmailInput, SCHEMA_LIMITS.EMAIL_MAX);
    const cleanName = sanitizeString(input.name, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    const cleanClassId = sanitizeString(input.assignedClassId, SCHEMA_LIMITS.ID_MAX);
    const cleanClassName = sanitizeString(input.assignedClassName, SCHEMA_LIMITS.CLASS_NAME_MAX);
    const batch = writeBatch(db);
    batch.set(doc(db, 'teacherInvites', code), {
      code,
      email: cleanEmail,
      name: cleanName,
      nuptk: sanitizeString(input.nuptk, SCHEMA_LIMITS.NUPTK_MAX),
      assignedClassId: cleanClassId,
      assignedClassName: cleanClassName,
      used: false,
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    // Automatically generate teacher QR pass (either immediately active or awaiting admin approval)
    const qrPassId = `qr_inv_${code}`.slice(0, SCHEMA_LIMITS.ID_MAX);
    batch.set(doc(db, 'qrPasses', qrPassId), {
      id: qrPassId,
      passCode: generateQrPassCode('teacher'),
      targetRole: 'teacher',
      email: cleanEmail,
      fullName: cleanName,
      studentId: '',
      studentName: '',
      classId: cleanClassId,
      className: cleanClassName,
      inviteCode: code,
      status: initialQrStatus,
      createdByUid: adminUid,
      claimedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return code;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('batas maksimal 3 guru') || error.message.includes('Admin utama'))
    ) {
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

export async function fetchQrPassesForAdmin(): Promise<QrAccessPass[]> {
  const path = 'qrPasses';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as QrAccessPass)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchQrPassesForTeacher(
  uid: string,
  assignedClassId?: string
): Promise<QrAccessPass[]> {
  const path = 'qrPasses';
  try {
    const q = assignedClassId
      ? query(collection(db, path), where('classId', '==', assignedClassId), limit(150))
      : query(collection(db, path), where('createdByUid', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as QrAccessPass)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchQrPassesForEmail(email: string): Promise<QrAccessPass[]> {
  const path = 'qrPasses';
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return [];
    const q = query(collection(db, path), where('email', '==', cleanEmail), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QrAccessPass);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createQrAccessPass(
  creatorUid: string,
  input: {
    targetRole: QrPassRole;
    email: string;
    fullName: string;
    studentId?: string;
    studentName?: string;
    classId: string;
    className: string;
    inviteCode?: string;
    initialStatus?: 'pending' | 'active';
  },
  customId?: string
): Promise<QrAccessPass> {
  const cleanEmailInput = input.email.trim().toLowerCase();
  if (cleanEmailInput === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Akun Admin utama (ikhwanster@gmail.com) tidak menggunakan kartu QR guru atau orang tua.');
  }
  const id = customId || makeSafeId(input.targetRole === 'teacher' ? 'qr_tch' : 'qr_par');
  const path = `qrPasses/${id}`;
  try {
    const cleanEmail = sanitizeString(cleanEmailInput, SCHEMA_LIMITS.EMAIL_MAX);
    const cleanPassCode = generateQrPassCode(input.targetRole);
    const status = input.initialStatus === 'pending' ? ('pending' as const) : ('active' as const);
    const payload = {
      id,
      passCode: cleanPassCode,
      targetRole: input.targetRole,
      email: cleanEmail,
      fullName: sanitizeString(input.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Pengguna',
      studentId: sanitizeString(input.studentId || '', SCHEMA_LIMITS.ID_MAX),
      studentName: sanitizeString(input.studentName || '', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      classId: sanitizeString(input.classId, SCHEMA_LIMITS.ID_MAX),
      className: sanitizeString(input.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
      inviteCode: sanitizeString(input.inviteCode || '', 40),
      status,
      createdByUid: creatorUid,
      claimedByUid: '',
    };
    await setDoc(doc(db, 'qrPasses', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function requestTeacherQrApproval(
  uid: string,
  email: string,
  input: {
    fullName: string;
    classId: string;
    className: string;
  }
): Promise<QrAccessPass> {
  const cleanEmail = sanitizeString(email.trim().toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
  if (!cleanEmail || cleanEmail === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Akun ini tidak dapat mengajukan permohonan akses guru.');
  }
  const id = makeSafeId('qr_req');
  const path = `qrPasses/${id}`;
  try {
    const payload = {
      id,
      passCode: generateQrPassCode('teacher'),
      targetRole: 'teacher' as const,
      email: cleanEmail,
      fullName: sanitizeString(input.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Calon Guru',
      studentId: '',
      studentName: '',
      classId: sanitizeString(input.classId, SCHEMA_LIMITS.ID_MAX),
      className: sanitizeString(input.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
      inviteCode: '',
      status: 'pending' as const,
      createdByUid: uid,
      claimedByUid: '',
    };
    await setDoc(doc(db, 'qrPasses', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveTeacherQrPass(
  adminUid: string,
  pass: QrAccessPass,
  targetClass: ClassGroup,
  nuptk = ''
): Promise<string> {
  if (pass.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Akun Admin utama tidak dapat diaktifkan sebagai Guru Kelas.');
  }
  const path = `qrPasses/${pass.id}`;
  try {
    const [existingTeachers, allInvites] = await Promise.all([
      fetchTeachersList(adminUid, true),
      fetchTeacherInvites(),
    ]);

    const existingInvite = pass.inviteCode
      ? allInvites.find((inv) => inv.code === pass.inviteCode)
      : allInvites.find(
          (inv) => !inv.used && inv.email.toLowerCase() === pass.email.toLowerCase()
        );

    const activeTeachersInGroup = existingTeachers.filter(
      (t) => t.uid !== adminUid && t.assignedClassId === targetClass.id
    ).length;
    const otherPendingInvitesInGroup = allInvites.filter(
      (inv) =>
        !inv.used &&
        inv.assignedClassId === targetClass.id &&
        (!existingInvite || inv.code !== existingInvite.code)
    ).length;

    if (activeTeachersInGroup + otherPendingInvitesInGroup >= MAX_TEACHERS_PER_GROUP) {
      throw new Error(
        `Kelompok ${targetClass.name} sudah memiliki ${MAX_TEACHERS_PER_GROUP} guru/undangan aktif (batas maksimal 3 guru per kelompok).`
      );
    }

    const inviteCode =
      existingInvite?.code || `GURU_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const cleanClassId = sanitizeString(targetClass.id, SCHEMA_LIMITS.ID_MAX);
    const cleanClassName = sanitizeString(targetClass.name, SCHEMA_LIMITS.CLASS_NAME_MAX);
    const batch = writeBatch(db);

    if (!existingInvite) {
      batch.set(doc(db, 'teacherInvites', inviteCode), {
        code: inviteCode,
        email: sanitizeString(pass.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
        name: sanitizeString(pass.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        nuptk: sanitizeString(nuptk, SCHEMA_LIMITS.NUPTK_MAX),
        assignedClassId: cleanClassId,
        assignedClassName: cleanClassName,
        used: false,
        createdByUid: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (existingInvite.assignedClassId !== cleanClassId) {
      batch.update(doc(db, 'teacherInvites', inviteCode), {
        assignedClassId: cleanClassId,
        assignedClassName: cleanClassName,
      });
    }

    batch.update(doc(db, 'qrPasses', pass.id), {
      classId: cleanClassId,
      className: cleanClassName,
      inviteCode,
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return inviteCode;
  } catch (error) {
    if (error instanceof Error && error.message.includes('batas maksimal 3 guru')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addParentManually(
  creatorUid: string,
  input: {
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
  }
): Promise<string> {
  const cleanEmail = sanitizeString(input.parentEmail.trim().toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Masukkan alamat email Google orang tua/wali yang valid.');
  }
  if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('Akun Admin utama (ikhwanster@gmail.com) tidak dapat ditambahkan sebagai Orang Tua / Wali Murid.');
  }

  if (input.existingStudent) {
    return saveStudent(
      creatorUid,
      {
        classId: input.existingStudent.classId,
        className: input.existingStudent.className,
        fullName: input.existingStudent.fullName,
        nickname: input.existingStudent.nickname,
        ageLabel: input.existingStudent.ageLabel,
        heightCm: input.existingStudent.heightCm,
        weightKg: input.existingStudent.weightKg,
        parentName: sanitizeString(input.parentName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || input.existingStudent.parentName,
        parentEmail: cleanEmail,
      },
      input.existingStudent
    );
  }

  if (!input.newStudent) {
    throw new Error('Pilih siswa yang ditautkan atau lengkapi data anak didik baru.');
  }

  return saveStudent(creatorUid, {
    classId: input.newStudent.classId,
    className: input.newStudent.className,
    fullName: sanitizeString(input.newStudent.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    nickname:
      sanitizeString(input.newStudent.nickname, SCHEMA_LIMITS.NICKNAME_MAX) ||
      input.newStudent.fullName.trim().split(' ')[0],
    ageLabel: sanitizeString(input.newStudent.ageLabel, SCHEMA_LIMITS.AGE_LABEL_MAX) || '4 – 5 tahun',
    heightCm: input.newStudent.heightCm || 110,
    weightKg: input.newStudent.weightKg || 19,
    parentName:
      sanitizeString(input.parentName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) ||
      `Orang Tua ${input.newStudent.nickname || input.newStudent.fullName}`,
    parentEmail: cleanEmail,
  });
}

export async function syncAutoQrPasses(
  creatorUid: string,
  isAdminUser: boolean,
  existingPasses: QrAccessPass[],
  invites: TeacherInvite[],
  students: Student[]
): Promise<number> {
  let createdCount = 0;
  let currentPath = 'qrPasses';
  try {
    const activePassKeys = new Set(
      existingPasses
        .filter((p) => p.status !== 'revoked')
        .map((p) => `${p.targetRole}:${p.email.toLowerCase()}:${p.studentId || p.inviteCode || p.classId}`)
    );

    const pendingItems: Array<{
      id: string;
      targetRole: QrPassRole;
      email: string;
      fullName: string;
      studentId: string;
      studentName: string;
      classId: string;
      className: string;
      inviteCode: string;
    }> = [];

    if (isAdminUser) {
      for (const inv of invites) {
        const cleanEmail = inv.email.trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@') || !inv.assignedClassId) continue;
        const key = `teacher:${cleanEmail}:${inv.code}`;
        const hasAnyForEmail = existingPasses.some(
          (p) =>
            p.targetRole === 'teacher' &&
            p.email.toLowerCase() === cleanEmail &&
            p.status !== 'revoked'
        );
        if (!activePassKeys.has(key) && !hasAnyForEmail) {
          const safeCode = inv.code.replace(/[^a-zA-Z0-9_-]/g, '');
          const candidateId = `qr_inv_${safeCode}`.slice(0, SCHEMA_LIMITS.ID_MAX);
          const idTaken = existingPasses.some((p) => p.id === candidateId);
          pendingItems.push({
            id: idTaken ? makeSafeId('qr_tch') : candidateId,
            targetRole: 'teacher',
            email: cleanEmail,
            fullName: inv.name,
            studentId: '',
            studentName: '',
            classId: inv.assignedClassId,
            className: inv.assignedClassName || 'Kelompok',
            inviteCode: inv.code,
          });
          activePassKeys.add(key);
        }
      }
    }

    for (const stu of students) {
      const cleanEmail = stu.parentEmail.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@') || !stu.classId) continue;
      const key = `parent:${cleanEmail}:${stu.id}`;
      if (!activePassKeys.has(key)) {
        const safeStuId = stu.id.replace(/[^a-zA-Z0-9_-]/g, '');
        const candidateId = `qr_par_${safeStuId}`.slice(0, SCHEMA_LIMITS.ID_MAX);
        const idTaken = existingPasses.some((p) => p.id === candidateId);
        pendingItems.push({
          id: idTaken ? makeSafeId('qr_par') : candidateId,
          targetRole: 'parent',
          email: cleanEmail,
          fullName: stu.parentName || `Orang Tua ${stu.nickname}`,
          studentId: stu.id,
          studentName: stu.fullName,
          classId: stu.classId,
          className: stu.className,
          inviteCode: '',
        });
        activePassKeys.add(key);
      }
    }

    if (pendingItems.length === 0) return 0;

    // Commit in safe chunks of up to 40 docs per batch
    for (let i = 0; i < pendingItems.length; i += 40) {
      const chunk = pendingItems.slice(i, i + 40);
      const batch = writeBatch(db);
      for (const item of chunk) {
        currentPath = `qrPasses/${item.id}`;
        batch.set(doc(db, 'qrPasses', item.id), {
          id: item.id,
          passCode: generateQrPassCode(item.targetRole),
          targetRole: item.targetRole,
          email: sanitizeString(item.email, SCHEMA_LIMITS.EMAIL_MAX),
          fullName: sanitizeString(item.fullName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Pengguna',
          studentId: sanitizeString(item.studentId, SCHEMA_LIMITS.ID_MAX),
          studentName: sanitizeString(item.studentName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
          classId: sanitizeString(item.classId, SCHEMA_LIMITS.ID_MAX),
          className: sanitizeString(item.className, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok',
          inviteCode: sanitizeString(item.inviteCode, 40),
          status: 'active',
          createdByUid: creatorUid,
          claimedByUid: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdCount += 1;
      }
      await batch.commit();
    }
    return createdCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, currentPath);
  }
}

export async function revokeQrAccessPass(passId: string): Promise<void> {
  const path = `qrPasses/${passId}`;
  try {
    await updateDoc(doc(db, 'qrPasses', passId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function regenerateQrAccessPass(
  creatorUid: string,
  oldPass: QrAccessPass
): Promise<QrAccessPass> {
  const newId = makeSafeId(oldPass.targetRole === 'teacher' ? 'qr_tch' : 'qr_par');
  const path = `qrPasses/${newId}`;
  try {
    const newPassCode = generateQrPassCode(oldPass.targetRole);
    const batch = writeBatch(db);
    if (oldPass.status !== 'revoked') {
      batch.update(doc(db, 'qrPasses', oldPass.id), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    }
    const payload = {
      id: newId,
      passCode: newPassCode,
      targetRole: oldPass.targetRole,
      email: oldPass.email.toLowerCase(),
      fullName: oldPass.fullName,
      studentId: oldPass.studentId,
      studentName: oldPass.studentName,
      classId: oldPass.classId,
      className: oldPass.className,
      inviteCode: oldPass.inviteCode,
      status: 'active' as const,
      createdByUid: creatorUid,
      claimedByUid: '',
    };
    batch.set(doc(db, 'qrPasses', newId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteQrAccessPass(passId: string): Promise<void> {
  const path = `qrPasses/${passId}`;
  try {
    await deleteDoc(doc(db, 'qrPasses', passId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function claimQrAccessPassByCode(
  uid: string,
  email: string,
  rawPassCode: string
): Promise<{
  status: 'claimed' | 'already_claimed' | 'pending' | 'not_found' | 'revoked';
  pass?: QrAccessPass;
}> {
  const cleanCode = rawPassCode.trim().toUpperCase();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanCode || !cleanEmail) {
    return { status: 'not_found' };
  }
  const passes = await fetchQrPassesForEmail(cleanEmail);
  const matched = passes.find((p) => p.passCode.toUpperCase() === cleanCode);
  if (!matched) {
    return { status: 'not_found' };
  }
  if (matched.status === 'pending') {
    return { status: 'pending', pass: matched };
  }
  if (matched.status === 'revoked') {
    return { status: 'revoked', pass: matched };
  }
  if (matched.status === 'claimed') {
    return { status: 'already_claimed', pass: matched };
  }

  const path = `qrPasses/${matched.id}`;
  try {
    await updateDoc(doc(db, 'qrPasses', matched.id), {
      status: 'claimed',
      claimedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return { status: 'claimed', pass: { ...matched, status: 'claimed', claimedByUid: uid } };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}


