import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNumber,
  makeSafeId,
  sanitizeString,
  SCHEMA_LIMITS,
  scoreToLevel,
  type AssessmentPoint,
  type ClassGroup,
  type NotificationItem,
  type ReportCard,
  type Student,
  type TeacherInvite,
  type TeacherProfile,
  type UserProfile,
} from '../types/raport';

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

export async function fetchClasses(uid: string, isAdminUser: boolean): Promise<ClassGroup[]> {
  const path = 'classes';
  try {
    const q = isAdminUser
      ? query(collection(db, path), orderBy('name', 'asc'), limit(50))
      : query(collection(db, path), where('teacherUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClassGroup).sort((a, b) => a.name.localeCompare(b.name));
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
    const cleanData = {
      name: sanitizeString(input.name, SCHEMA_LIMITS.CLASS_NAME_MAX) || 'Kelompok Belajar',
      schoolName: sanitizeString(input.schoolName, SCHEMA_LIMITS.SCHOOL_NAME_MAX) || 'BKB PAUD Pelangi Bangsa',
      academicYear: sanitizeString(input.academicYear, SCHEMA_LIMITS.ACADEMIC_YEAR_MAX) || '2025 – 2026',
      semester: input.semester === '1' ? ('1' as const) : ('2' as const),
      teacherName: sanitizeString(input.teacherName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Guru Kelas',
      teacherNuptk: sanitizeString(input.teacherNuptk, SCHEMA_LIMITS.NUPTK_MAX),
      principalName: sanitizeString(input.principalName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Kepala Sekolah',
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

export async function removeClassGroup(classId: string): Promise<void> {
  const path = `classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchStudentsForTeacher(uid: string, isAdminUser: boolean): Promise<Student[]> {
  const path = 'students';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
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
    // Silently bind parentUid on first login if still empty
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

export async function fetchAssessmentsForTeacher(uid: string, isAdminUser: boolean): Promise<AssessmentPoint[]> {
  const path = 'assessments';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(250))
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

export async function fetchReportsForTeacher(uid: string, isAdminUser: boolean): Promise<ReportCard[]> {
  const path = 'reports';
  try {
    const q = isAdminUser
      ? query(collection(db, path), limit(150))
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
      schoolName: sanitizeString(input.schoolName, SCHEMA_LIMITS.SCHOOL_NAME_MAX) || 'BKB PAUD Pelangi Bangsa',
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
      principalName: sanitizeString(input.principalName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Kepala Sekolah',
      principalNuptk: sanitizeString(input.principalNuptk, SCHEMA_LIMITS.NUPTK_MAX),
      reportCity: sanitizeString(input.reportCity, 60) || 'Jakarta',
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

export async function fetchTeachersList(): Promise<TeacherProfile[]> {
  const path = 'teachers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as TeacherProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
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
  input: { email: string; name: string; nuptk: string }
): Promise<string> {
  const code = `GURU_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const path = `teacherInvites/${code}`;
  try {
    await setDoc(doc(db, 'teacherInvites', code), {
      code,
      email: sanitizeString(input.email.toLowerCase(), SCHEMA_LIMITS.EMAIL_MAX),
      name: sanitizeString(input.name, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      nuptk: sanitizeString(input.nuptk, SCHEMA_LIMITS.NUPTK_MAX),
      used: false,
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
