import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  QrCode,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  addAssessmentWithNotification,
  addParentManually,
  approveTeacherQrPass,
  claimQrAccessPassByCode,
  claimTeacherInvite,
  createTeacherInvite,
  deleteQrAccessPass,
  ensureAllThreeLevelGroups,
  ensureUserProfile,
  fetchAssessmentsForParent,
  fetchAssessmentsForTeacher,
  fetchAttendanceForParent,
  fetchAttendanceForTeacher,
  fetchClasses,
  fetchDailyNotesForParent,
  fetchDailyNotesForTeacher,
  fetchPublishedReportsForParent,
  fetchQrPassesForAdmin,
  fetchQrPassesForEmail,
  fetchQrPassesForTeacher,
  fetchReportsForTeacher,
  fetchStudentsForParent,
  fetchStudentsForTeacher,
  fetchTeacherInvites,
  fetchTeacherProfile,
  fetchTeachersList,
  markNotificationRead,
  regenerateQrAccessPass,
  removeAssessmentPoint,
  removeClassGroup,
  removeDailyLearningNote,
  removeStudent,
  requestTeacherQrApproval,
  revokeQrAccessPass,
  saveClassGroup,
  saveDailyClassAttendance,
  saveDailyLearningNote,
  saveMonthlyAttendanceSummary,
  saveReportCard,
  saveStudent,
  submitParentReflection,
  syncAutoQrPasses,
  updateTeacherAssignment,
} from './lib/firestoreService';
import { seedReferenceYumnaData } from './lib/seedReferenceData';
import { exportReportCardPdf } from './lib/raportPdf';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  LEVEL_META,
  extractQrCodeFromText,
  scoreToLevel,
  type AssessmentPoint,
  type AttendanceRecord,
  type ClassGroup,
  type DailyLearningNote,
  type NotificationItem,
  type QrAccessPass,
  type ReportCard,
  type Student,
  type TeacherInvite,
  type TeacherProfile,
} from './types/raport';
import { SchoolEmblem } from './components/SchoolEmblem';
import { GrowthCharts } from './components/GrowthCharts';
import { ReportDocumentView } from './components/ReportDocumentView';
import { ReportEditorModal } from './components/ReportEditorModal';
import { ClassManagementView } from './components/ClassManagementView';
import { NotificationPanel } from './components/NotificationPanel';
import { AssessmentModal } from './components/AssessmentModal';
import { AttendanceRecapView } from './components/AttendanceRecapView';
import { DailyNotesView } from './components/DailyNotesView';
import { QrLoginPage } from './components/QrLoginPage';
import { QrAccessAdminView } from './components/QrAccessAdminView';
import { TeacherAccessRequestCard } from './components/TeacherAccessRequestCard';

type NavTab = 'overview' | 'notes' | 'report' | 'attendance' | 'classes' | 'qr' | 'notifications';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  const [teachersList, setTeachersList] = useState<TeacherProfile[]>([]);
  const [pendingInvites, setPendingInvites] = useState<TeacherInvite[]>([]);
  const [adminInvites, setAdminInvites] = useState<TeacherInvite[]>([]);

  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<AssessmentPoint[]>([]);
  const [reports, setReports] = useState<ReportCard[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [dailyNotes, setDailyNotes] = useState<DailyLearningNote[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [qrPasses, setQrPasses] = useState<QrAccessPass[]>([]);
  const [myQrPasses, setMyQrPasses] = useState<QrAccessPass[]>([]);

  const [pendingQrCode, setPendingQrCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('qr') || '';
    const extracted = extractQrCodeFromText(raw);
    return extracted.length >= 8 ? extracted : '';
  });
  const pendingQrCodeRef = useRef<string>(pendingQrCode);
  const [qrBannerMessage, setQrBannerMessage] = useState<{
    tone: 'success' | 'warning';
    text: string;
  } | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [viewAsParent, setViewAsParent] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [assessmentTargetStudent, setAssessmentTargetStudent] = useState<Student | null>(null);
  const [reportEditorTarget, setReportEditorTarget] = useState<{
    student: Student;
    existing?: ReportCard;
  } | null>(null);

  const userEmail = (user?.email || '').toLowerCase();
  // Pure role separation: ikhwanster@gmail.com is strictly Admin Sekolah (never teacher or parent)
  const isAdmin = Boolean(user && user.emailVerified && userEmail === BOOTSTRAP_ADMIN_EMAIL);
  const isTeacher = Boolean(!isAdmin && teacherProfile);
  const hasStaffAccess = isAdmin || isTeacher;
  const isTeacherMode = isAdmin || (isTeacher && !viewAsParent);

  useEffect(() => {
    pendingQrCodeRef.current = pendingQrCode;
  }, [pendingQrCode]);

  // Clear QR/portal query parameters from the address bar once captured in memory
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('qr') || url.searchParams.has('portal') || url.searchParams.has('sid')) {
      url.searchParams.delete('qr');
      url.searchParams.delete('portal');
      url.searchParams.delete('sid');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', next);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadWorkspaceData = useCallback(async (currentUser: User) => {
    setLoadingData(true);
    setWorkspaceError(null);
    try {
      const email = (currentUser.email || '').toLowerCase();
      const adminFlag = Boolean(currentUser.emailVerified && email === BOOTSTRAP_ADMIN_EMAIL);

      await ensureUserProfile(
        currentUser.uid,
        email,
        currentUser.displayName || email.split('@')[0],
        adminFlag
      );

      let tProfile = adminFlag ? null : await fetchTeacherProfile(currentUser.uid);

      // Verify and redeem pending QR login pass if present
      let verifiedTeacherPass = false;
      const codeToVerify = pendingQrCodeRef.current;
      if (codeToVerify) {
        pendingQrCodeRef.current = '';
        setPendingQrCode('');
        try {
          const qrResult = await claimQrAccessPassByCode(currentUser.uid, email, codeToVerify);
          if (qrResult.status === 'claimed') {
            if (qrResult.pass?.targetRole === 'teacher') {
              verifiedTeacherPass = true;
            }
            const roleLabel =
              qrResult.pass?.targetRole === 'teacher' ? 'Guru Kelas' : 'Orang Tua / Wali Murid';
            setQrBannerMessage({
              tone: 'success',
              text: `Kartu QR terverifikasi (${qrResult.pass?.passCode}). Akses Anda aktif sebagai ${roleLabel}${
                qrResult.pass?.className ? ` · Kelompok ${qrResult.pass.className}` : ''
              }.`,
            });
          } else if (qrResult.status === 'already_claimed') {
            if (qrResult.pass?.targetRole === 'teacher') {
              verifiedTeacherPass = true;
            }
            setQrBannerMessage({
              tone: 'success',
              text: `Kartu QR (${qrResult.pass?.passCode}) terverifikasi. Selamat datang kembali di browser ini.`,
            });
          } else if (qrResult.status === 'pending') {
            setQrBannerMessage({
              tone: 'warning',
              text: `Kartu QR Anda masih menunggu persetujuan Admin. Anda belum dapat masuk sebagai Guru Kelas sampai Admin menyetujuinya.`,
            });
          } else if (qrResult.status === 'revoked') {
            setQrBannerMessage({
              tone: 'warning',
              text: `Kartu QR (${qrResult.pass?.passCode || codeToVerify}) telah dicabut atau ditolak oleh Admin. Silakan hubungi Admin.`,
            });
          } else {
            setQrBannerMessage({
              tone: 'warning',
              text: `Kode QR (${codeToVerify}) tidak cocok dengan email Google ${email}. Pastikan Anda masuk menggunakan email yang disetujui Admin.`,
            });
          }
        } catch {
          setQrBannerMessage({
            tone: 'warning',
            text: `Gagal memverifikasi kode QR (${codeToVerify}). Silakan coba kembali atau hubungi Admin.`,
          });
        }
      }

      // Fetch non-admin teacher invites and own QR passes (for approval status & auto-activation)
      if (!adminFlag && !tProfile) {
        const [invites, ownPasses] = await Promise.all([
          fetchTeacherInvites(email),
          fetchQrPassesForEmail(email),
        ]);
        const unusedInvites = invites.filter((inv) => !inv.used);
        setMyQrPasses(ownPasses);

        // Auto-activate teacher account when logging in with an Admin-approved active/claimed teacher QR
        if (verifiedTeacherPass && unusedInvites.length > 0) {
          try {
            await claimTeacherInvite(currentUser.uid, unusedInvites[0]);
            tProfile = await fetchTeacherProfile(currentUser.uid);
            setPendingInvites([]);
            setQrBannerMessage({
              tone: 'success',
              text: `Login QR Guru berhasil! Akun Guru Kelas (${unusedInvites[0].name} · Kelompok ${unusedInvites[0].assignedClassName}) telah aktif di browser Anda.`,
            });
          } catch {
            setPendingInvites(unusedInvites);
          }
        } else {
          setPendingInvites(unusedInvites);
        }
      } else {
        setPendingInvites([]);
        setMyQrPasses([]);
      }

      setTeacherProfile(tProfile);
      const hasStaff = adminFlag || Boolean(tProfile);

      if (adminFlag) {
        const allInvites = await fetchTeacherInvites();
        setAdminInvites(allInvites);
      } else {
        setAdminInvites([]);
      }

      if (hasStaff) {
        const assignedId = tProfile?.assignedClassId || '';
        const [clsList, stuList, assList, repList, tList, attList, notesList, qrList] =
          await Promise.all([
            fetchClasses(adminFlag),
            fetchStudentsForTeacher(currentUser.uid, adminFlag, assignedId),
            fetchAssessmentsForTeacher(currentUser.uid, adminFlag, assignedId),
            fetchReportsForTeacher(currentUser.uid, adminFlag, assignedId),
            fetchTeachersList(currentUser.uid, adminFlag, assignedId),
            fetchAttendanceForTeacher(currentUser.uid, adminFlag, assignedId),
            fetchDailyNotesForTeacher(currentUser.uid, adminFlag, assignedId),
            adminFlag
              ? fetchQrPassesForAdmin()
              : fetchQrPassesForTeacher(currentUser.uid, assignedId),
          ]);
        setClasses(clsList);
        setStudents(stuList);
        setAssessments(assList);
        setReports(repList);
        // Never include pure admin UID in the teacher roster
        setTeachersList(adminFlag ? tList.filter((t) => t.uid !== currentUser.uid) : tList);
        setAttendanceRecords(attList);
        setDailyNotes(notesList);
        setQrPasses(qrList);
      } else {
        const [stuList, assList, repList, attList, notesList] = await Promise.all([
          fetchStudentsForParent(email, currentUser.uid),
          fetchAssessmentsForParent(email),
          fetchPublishedReportsForParent(email),
          fetchAttendanceForParent(email),
          fetchDailyNotesForParent(email),
        ]);
        setClasses([]);
        setStudents(stuList);
        setAssessments(assList);
        setReports(repList);
        setTeachersList([]);
        setAttendanceRecords(attList);
        setDailyNotes(notesList);
        setQrPasses([]);
      }
    } catch (error) {
      setWorkspaceError(
        error instanceof Error ? error.message : 'Gagal memuat data dari Firestore.'
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setClasses([]);
      setStudents([]);
      setAssessments([]);
      setReports([]);
      setAttendanceRecords([]);
      setDailyNotes([]);
      setNotifications([]);
      setQrPasses([]);
      setMyQrPasses([]);
      setTeacherProfile(null);
      return;
    }
    void loadWorkspaceData(user);
  }, [authReady, user, loadWorkspaceData]);

  // Real-time notifications listener (onSnapshot gated on authReady & user)
  useEffect(() => {
    if (!authReady || !user || !user.email) return;

    const email = user.email.toLowerCase();
    const adminFlag = Boolean(user.emailVerified && email === BOOTSTRAP_ADMIN_EMAIL);
    const isTeacher = adminFlag || Boolean(teacherProfile);

    const notifQuery = isTeacher
      ? adminFlag
        ? query(collection(db, 'notifications'), limit(50))
        : query(collection(db, 'notifications'), where('teacherUid', '==', user.uid), limit(50))
      : query(collection(db, 'notifications'), where('recipientEmail', '==', email), limit(50));

    const unsubscribe = onSnapshot(
      notifQuery,
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as NotificationItem);
        items.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });
        setNotifications(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );

    return unsubscribe;
  }, [authReady, user, teacherProfile]);

  const handleLogin = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      const rawMessage = error instanceof Error ? error.message : '';
      if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'domain-vercel-anda';
        setAuthError(
          `Domain "${host}" belum didaftarkan di Firebase Authentication. Tambahkan "${host}" pada menu Authentication > Settings > Authorized domains di Firebase Console.`
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Jendela login Google ditutup sebelum proses masuk selesai.');
      } else {
        setAuthError(rawMessage || 'Gagal masuk dengan akun Google. Silakan coba kembali.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setViewAsParent(false);
    setActiveTab('overview');
    setQrBannerMessage(null);
    setPendingQrCode('');
    pendingQrCodeRef.current = '';
  };

  const handleClaimTeacherInvite = async (invite: TeacherInvite) => {
    if (!user) return;
    await claimTeacherInvite(user.uid, invite);
    await loadWorkspaceData(user);
  };

  const handleSeedReference = async () => {
    if (!user) return;
    setSeeding(true);
    setWorkspaceError(null);
    try {
      await seedReferenceYumnaData(user.uid, user.email || BOOTSTRAP_ADMIN_EMAIL);
      await loadWorkspaceData(user);
    } catch (error) {
      setWorkspaceError(
        error instanceof Error ? error.message : 'Gagal memuat data referensi Yumna.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const selectedStudent = useMemo(() => {
    if (students.length === 0) return undefined;
    return students.find((s) => s.id === selectedStudentId) || students[0];
  }, [students, selectedStudentId]);

  const selectedStudentAssessments = useMemo(() => {
    if (!selectedStudent) return [];
    return assessments.filter((a) => a.studentId === selectedStudent.id);
  }, [assessments, selectedStudent]);

  const selectedStudentReport = useMemo(() => {
    if (!selectedStudent) return undefined;
    const list = reports.filter((r) => r.studentId === selectedStudent.id);
    if (!isTeacherMode) {
      return list.find((r) => r.status === 'published');
    }
    return list[0];
  }, [reports, selectedStudent, isTeacherMode]);

  const visibleNotifications = useMemo(() => {
    if (!isTeacherMode) {
      return notifications.filter((n) => n.recipientRole === 'parent');
    }
    return notifications;
  }, [notifications, isTeacherMode]);

  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !n.isRead).length,
    [visibleNotifications]
  );

  // Loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <SchoolEmblem size={56} />
          <p className="text-sm text-slate-500">Memuat sistem raport digital...</p>
        </div>
      </div>
    );
  }

  // Signed-out WhatsApp Web–style QR Login Page
  if (!user) {
    return (
      <QrLoginPage
        signingIn={signingIn}
        authError={authError}
        pendingQrCode={pendingQrCode}
        onSetPendingQrCode={(code) => {
          setPendingQrCode(code);
          pendingQrCodeRef.current = code;
        }}
        onGoogleSignIn={handleLogin}
      />
    );
  }

  // Authenticated Workspace
  const pendingQrApprovalCount = isAdmin
    ? qrPasses.filter((p) => p.status === 'pending').length
    : 0;

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard; badge?: number; teacherOnly?: boolean }[] = [
    { id: 'overview', label: 'Grafik & Ringkasan', icon: TrendingUp },
    { id: 'notes', label: 'Catatan Harian Belajar', icon: NotebookPen },
    { id: 'report', label: 'Raport Resmi & PDF', icon: BookOpen },
    { id: 'attendance', label: isTeacherMode ? 'Absensi Bulanan' : 'Kehadiran Anak', icon: CalendarCheck },
    { id: 'classes', label: 'Manajemen Kelas', icon: Users, teacherOnly: true },
    {
      id: 'qr',
      label: 'Akses & QR Login',
      icon: QrCode,
      teacherOnly: true,
      badge: pendingQrApprovalCount,
    },
    { id: 'notifications', label: 'Notifikasi Nilai', icon: Bell, badge: unreadCount },
  ];

  const visibleNavItems = navItems.filter((item) => !item.teacherOnly || isTeacherMode);
  const currentTab: NavTab =
    (activeTab === 'classes' || activeTab === 'qr') && !isTeacherMode ? 'overview' : activeTab;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <SchoolEmblem size={38} />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-900 truncate">
              Pelangi Bangsa
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {isAdmin
                ? 'Admin Sekolah'
                : isTeacherMode
                  ? teacherProfile?.assignedClassName
                    ? `Guru Kelas · ${teacherProfile.assignedClassName}`
                    : 'Guru Kelas'
                  : 'Orang Tua / Wali Murid'}
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                  active
                    ? 'bg-violet-50 text-violet-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-xs font-bold text-violet-700 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {students.length > 0 && (
            <div className="pt-5 mt-4 border-t border-slate-100 px-2">
              <label htmlFor="sidebar-student" className="block text-xs font-medium text-slate-500 mb-1.5">
                {isTeacherMode ? 'Siswa Dipantau' : 'Ananda'}
              </label>
              <select
                id="sidebar-student"
                value={selectedStudent?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.displayName || 'Pengguna'}
            </p>
            <p className="text-[11px] text-slate-500 font-mono truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 flex">
          <div className="w-72 bg-white h-full flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <SchoolEmblem size={32} />
                <span className="font-display text-sm font-bold text-slate-900">Pelangi Bangsa</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="py-4 space-y-1 flex-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-violet-50 text-violet-800' : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-mono text-xs font-bold text-violet-700">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 clean single-line zones */}
        <header className="bg-white border-b border-slate-200 px-5 lg:px-8 py-3.5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap shrink-0 truncate">
              Raport Digital BKB PAUD Pelangi Bangsa
            </span>
          </div>

          <div className="hidden xl:flex items-center gap-4 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'overview' ? 'text-violet-700 font-semibold' : ''}`}
            >
              Perkembangan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'notes' ? 'text-violet-700 font-semibold' : ''}`}
            >
              Catatan Harian
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'report' ? 'text-violet-700 font-semibold' : ''}`}
            >
              Raport PDF
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('attendance')}
              className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'attendance' ? 'text-violet-700 font-semibold' : ''}`}
            >
              Absensi
            </button>
            {isTeacherMode && (
              <button
                type="button"
                onClick={() => setActiveTab('classes')}
                className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'classes' ? 'text-violet-700 font-semibold' : ''}`}
              >
                Kelas
              </button>
            )}
            {isTeacherMode && (
              <button
                type="button"
                onClick={() => setActiveTab('qr')}
                className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'qr' ? 'text-violet-700 font-semibold' : ''}`}
              >
                Akses QR
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`hover:text-slate-900 whitespace-nowrap shrink-0 ${currentTab === 'notifications' ? 'text-violet-700 font-semibold' : ''}`}
            >
              Notifikasi{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          </div>

          <div className="shrink-0">
            {selectedStudentReport ? (
              <button
                type="button"
                onClick={() => exportReportCardPdf(selectedStudentReport)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor PDF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                Notifikasi
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1200px] w-full mx-auto space-y-6">
          {workspaceError && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-5 py-3.5 flex items-start justify-between gap-4 text-sm text-rose-800">
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-xs font-semibold text-rose-700 hover:text-rose-900 whitespace-nowrap shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {qrBannerMessage && (
            <div
              className={`border rounded-xl px-5 py-3.5 flex items-start justify-between gap-4 text-sm ${
                qrBannerMessage.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <span>{qrBannerMessage.text}</span>
              <button
                type="button"
                onClick={() => setQrBannerMessage(null)}
                className="text-xs font-semibold opacity-80 hover:opacity-100 whitespace-nowrap shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Workspace Toolbar (Pure role label + Student selector + Teacher-only preview switch) */}
          {(hasStaffAccess || students.length > 1) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>
                  Peran Aktif:{' '}
                  <strong className="text-slate-800">
                    {isAdmin
                      ? 'Admin Sekolah'
                      : isTeacherMode
                        ? 'Guru Kelas'
                        : 'Orang Tua / Wali Murid'}
                  </strong>
                </span>
                {selectedStudent && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Siswa: <strong className="text-slate-800">{selectedStudent.fullName}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Kelompok {selectedStudent.className}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {students.length > 0 && (
                  <select
                    aria-label="Pilih Siswa"
                    value={selectedStudent?.id || ''}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="lg:hidden rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                )}

                {isTeacher && (
                  <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setViewAsParent(false)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        !viewAsParent
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Mode Guru
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewAsParent(true)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        viewAsParent
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pratinjau Orang Tua
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Pending Teacher Invite Banner */}
          {pendingInvites.length > 0 && (
            <div className="bg-white border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Undangan Akses Guru Kelas Tersedia
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Email Anda terdaftar sebagai Guru Kelas ({pendingInvites[0].name}
                  {pendingInvites[0].assignedClassName ? ` · Kelompok ${pendingInvites[0].assignedClassName}` : ''}
                  ). Aktifkan akses guru untuk mengelola kelas dan menyusun raport.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleClaimTeacherInvite(pendingInvites[0])}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Aktifkan Akun Guru
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loadingData ? (
            <div className="space-y-4">
              <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : students.length === 0 && currentTab !== 'classes' && currentTab !== 'qr' ? (
            /* Empty State for New Teacher or Unlinked Parent */
            <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
              <div className="mx-auto w-14 h-14 flex items-center justify-center mb-4">
                <SchoolEmblem size={56} />
              </div>
              {isTeacherMode ? (
                <>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    {isAdmin
                      ? 'Selamat Datang di Panel Admin BKB PAUD Pelangi Bangsa'
                      : 'Selamat Datang di Portal Guru BKB PAUD Pelangi Bangsa'}
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {isAdmin
                      ? 'Sebagai Admin Sekolah, Anda mengelola kelompok belajar, menambah guru & orang tua secara manual, menyetujui permohonan QR guru, serta memantau seluruh data raport. Anda dapat memulai dengan memuat data contoh resmi atau mengelola data secara manual.'
                      : 'Database Firestore Anda telah siap. Anda dapat langsung memuat data contoh resmi Raport Semester 2 ananda Yumna Hadika Afra (Kelompok Bulan) sesuai dokumen referensi, atau mulai membuat kelompok belajar baru secara manual.'}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('qr')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <QrCode className="w-4 h-4" />
                        Kelola Guru, Orang Tua & QR
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={handleSeedReference}
                      className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isAdmin
                          ? 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50'
                          : 'text-white bg-violet-700 hover:bg-violet-800'
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                      {seeding ? 'Memuat Data Referensi...' : 'Muat Data Referensi Raport Yumna'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('classes')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Kelola Kelas Manual
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Akun Belum Tertaut ke Siswa atau Kelas
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Email Google Anda (<span className="font-mono text-slate-900">{user.email}</span>) belum ditautkan ke data anak didik sebagai orang tua/wali. Jika Anda orang tua murid, mohon hubungi Admin atau Guru Kelas.
                  </p>
                  <TeacherAccessRequestCard
                    userEmail={userEmail}
                    defaultName={user.displayName || userEmail.split('@')[0]}
                    myQrPasses={myQrPasses}
                    onSubmitRequest={async (input) => {
                      await requestTeacherQrApproval(user.uid, userEmail, input);
                      await loadWorkspaceData(user);
                    }}
                  />
                </>
              )}
            </div>
          ) : (
            /* Main Tab Views */
            <>
              {currentTab === 'overview' && selectedStudent && (
                <div className="space-y-6">
                  {/* Latest Notification Banner if unread exists */}
                  {unreadCount > 0 && (
                    <div className="bg-white border border-violet-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <Bell className="w-4 h-4 text-violet-700 mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {visibleNotifications.find((n) => !n.isRead)?.title}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {visibleNotifications.find((n) => !n.isRead)?.message}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('notifications')}
                        className="text-xs font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap shrink-0"
                      >
                        Lihat {unreadCount} Notifikasi
                      </button>
                    </div>
                  )}

                  {/* Growth Chart */}
                  <GrowthCharts
                    student={selectedStudent}
                    assessments={selectedStudentAssessments}
                    canAddAssessment={isTeacherMode}
                    onAddAssessment={() => setAssessmentTargetStudent(selectedStudent)}
                  />

                  {/* Periodic History Table & Quick Report Summary */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Riwayat Penilaian Berkala
                        </h3>
                        {isTeacherMode && (
                          <button
                            type="button"
                            onClick={() => setAssessmentTargetStudent(selectedStudent)}
                            className="text-xs font-medium text-violet-700 hover:text-violet-900 whitespace-nowrap"
                          >
                            + Catat Periode
                          </button>
                        )}
                      </div>
                      {selectedStudentAssessments.length === 0 ? (
                        <div className="p-6 text-sm text-slate-500">
                          Belum ada catatan nilai berkala.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                <th className="py-2.5 px-4">Periode</th>
                                <th className="py-2.5 px-3">Agama</th>
                                <th className="py-2.5 px-3">Jati Diri</th>
                                <th className="py-2.5 px-3">Literasi</th>
                                <th className="py-2.5 px-4">TB / BB</th>
                                {isTeacherMode && <th className="py-2.5 px-3 text-right">Hapus</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {[...selectedStudentAssessments]
                                .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate))
                                .map((pt) => (
                                  <tr key={pt.id} className="hover:bg-slate-50">
                                    <td className="py-2.5 px-4">
                                      <p className="font-medium text-slate-900">{pt.periodLabel}</p>
                                      <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                        {pt.recordedDate}
                                      </p>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-emerald-700">
                                      {pt.agamaScore.toFixed(1)} ({LEVEL_META[scoreToLevel(pt.agamaScore)].shortLabel})
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-violet-700">
                                      {pt.jatiDiriScore.toFixed(1)} ({LEVEL_META[scoreToLevel(pt.jatiDiriScore)].shortLabel})
                                    </td>
                                    <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-sky-700">
                                      {pt.literasiStemScore.toFixed(1)} ({LEVEL_META[scoreToLevel(pt.literasiStemScore)].shortLabel})
                                    </td>
                                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                      {pt.heightCm}cm / {pt.weightKg}kg
                                    </td>
                                    {isTeacherMode && (
                                      <td className="py-2.5 px-3 text-right">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await removeAssessmentPoint(pt.id);
                                            if (user) await loadWorkspaceData(user);
                                          }}
                                          className="text-slate-400 hover:text-rose-600 font-medium"
                                        >
                                          Hapus
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Quick Report Card Summary */}
                    <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Status Raport Semester</p>
                        <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                          {selectedStudentReport
                            ? `Raport Semester ${selectedStudentReport.semesterLabel}`
                            : 'Raport Belum Disusun'}
                        </h3>
                        {selectedStudentReport ? (
                          <div className="mt-4 space-y-3 text-sm">
                            <p className="text-slate-600 leading-relaxed line-clamp-4">
                              {selectedStudentReport.teacherReflection || selectedStudentReport.agamaSummary}
                            </p>
                            <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
                              <div className="bg-slate-50 rounded-lg p-2">
                                <span className="text-slate-500 block">Sakit</span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {selectedStudentReport.sickDays}
                                </span>
                              </div>
                              <div className="bg-slate-50 rounded-lg p-2">
                                <span className="text-slate-500 block">Izin</span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {selectedStudentReport.permitDays}
                                </span>
                              </div>
                              <div className="bg-slate-50 rounded-lg p-2">
                                <span className="text-slate-500 block">Alpa</span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {selectedStudentReport.absentDays}
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-slate-500 mt-3">
                            {isTeacherMode
                              ? 'Susun raport semester lengkap untuk diterbitkan kepada orang tua dan diekspor ke PDF.'
                              : 'Guru kelas belum menerbitkan raport semester untuk ananda.'}
                          </p>
                        )}
                      </div>

                      <div className="mt-6 flex flex-wrap gap-2.5">
                        {selectedStudentReport ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTab('report')}
                              className="flex-1 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              Buka Raport Lengkap
                            </button>
                            <button
                              type="button"
                              onClick={() => exportReportCardPdf(selectedStudentReport)}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          </>
                        ) : (
                          isTeacherMode && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportEditorTarget({ student: selectedStudent, existing: undefined })
                              }
                              className="w-full px-4 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors"
                            >
                              Susun Raport Semester
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'report' && selectedStudent && (
                selectedStudentReport ? (
                  <ReportDocumentView
                    report={selectedStudentReport}
                    isTeacherMode={isTeacherMode}
                    onEditReport={() =>
                      setReportEditorTarget({
                        student: selectedStudent,
                        existing: selectedStudentReport,
                      })
                    }
                    onSubmitParentReflection={async (reflection, signerName) => {
                      if (!user) return;
                      await submitParentReflection(user.uid, selectedStudentReport, reflection, signerName);
                      await loadWorkspaceData(user);
                    }}
                  />
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                    <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Raport Semester Belum Tersedia
                    </h3>
                    <p className="text-sm text-slate-500 mt-1 mb-5">
                      {isTeacherMode
                        ? `Belum ada dokumen raport untuk ${selectedStudent.fullName}.`
                        : `Guru kelas belum menerbitkan raport semester untuk ${selectedStudent.fullName}.`}
                    </p>
                    {isTeacherMode && (
                      <button
                        type="button"
                        onClick={() => setReportEditorTarget({ student: selectedStudent })}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg"
                      >
                        <Plus className="w-4 h-4" />
                        Susun Raport Sekarang
                      </button>
                    )}
                  </div>
                )
              )}

              {currentTab === 'classes' && isTeacherMode && (
                <ClassManagementView
                  classes={classes}
                  students={students}
                  assessments={assessments}
                  reports={reports}
                  isAdmin={isAdmin}
                  assignedClassId={teacherProfile?.assignedClassId}
                  teachers={teachersList}
                  teacherInvites={adminInvites}
                  onEnsureThreeGroups={async () => {
                    if (!user) return;
                    await ensureAllThreeLevelGroups(user.uid, isAdmin);
                    await loadWorkspaceData(user);
                  }}
                  onSaveClass={async (data, existingId) => {
                    if (!user) return;
                    await saveClassGroup(user.uid, data, existingId);
                    await loadWorkspaceData(user);
                  }}
                  onDeleteClass={async (classId) => {
                    if (!user) return;
                    await removeClassGroup(classId);
                    await loadWorkspaceData(user);
                  }}
                  onSaveStudent={async (data, existingStu) => {
                    if (!user) return;
                    await saveStudent(user.uid, data, existingStu);
                    await loadWorkspaceData(user);
                  }}
                  onDeleteStudent={async (stuId) => {
                    if (!user) return;
                    await removeStudent(stuId);
                    await loadWorkspaceData(user);
                  }}
                  onOpenAddAssessment={(stu) => setAssessmentTargetStudent(stu)}
                  onOpenStudentNotes={(stu) => {
                    setSelectedStudentId(stu.id);
                    setActiveTab('notes');
                  }}
                  onSelectStudentProgress={(stu) => {
                    setSelectedStudentId(stu.id);
                    setActiveTab('overview');
                  }}
                  onOpenStudentReport={(stu) => {
                    setSelectedStudentId(stu.id);
                    const existing = reports.find((r) => r.studentId === stu.id);
                    if (existing) {
                      setActiveTab('report');
                    } else {
                      setReportEditorTarget({ student: stu });
                    }
                  }}
                  onCreateTeacherInvite={async (input) => {
                    if (!user) return '';
                    const code = await createTeacherInvite(user.uid, input);
                    await loadWorkspaceData(user);
                    return code;
                  }}
                  onReassignTeacher={async (teacherUid, nextClassId, nextClassName) => {
                    if (!user) return;
                    await updateTeacherAssignment(teacherUid, nextClassId, nextClassName);
                    await loadWorkspaceData(user);
                  }}
                />
              )}

              {currentTab === 'qr' && isTeacherMode && (
                <QrAccessAdminView
                  qrPasses={qrPasses}
                  classes={classes}
                  students={students}
                  teachers={teachersList}
                  teacherInvites={adminInvites}
                  isAdmin={isAdmin}
                  assignedClassId={teacherProfile?.assignedClassId}
                  onSyncAutoPasses={async () => {
                    if (!user) return 0;
                    const created = await syncAutoQrPasses(
                      user.uid,
                      isAdmin,
                      qrPasses,
                      adminInvites,
                      students
                    );
                    await loadWorkspaceData(user);
                    return created;
                  }}
                  onAddTeacherManual={async (input) => {
                    if (!user) return '';
                    const code = await createTeacherInvite(
                      user.uid,
                      {
                        email: input.email,
                        name: input.name,
                        nuptk: input.nuptk,
                        assignedClassId: input.assignedClassId,
                        assignedClassName: input.assignedClassName,
                      },
                      input.initialQrStatus
                    );
                    await loadWorkspaceData(user);
                    return code;
                  }}
                  onAddParentManual={async (input) => {
                    if (!user) return;
                    await addParentManually(user.uid, input);
                    await loadWorkspaceData(user);
                  }}
                  onApproveTeacherPass={async (pass, targetClass, nuptk) => {
                    if (!user) return;
                    await approveTeacherQrPass(user.uid, pass, targetClass, nuptk);
                    await loadWorkspaceData(user);
                  }}
                  onRegeneratePass={async (pass) => {
                    if (!user) return;
                    await regenerateQrAccessPass(user.uid, pass);
                    await loadWorkspaceData(user);
                  }}
                  onRevokePass={async (passId) => {
                    if (!user) return;
                    await revokeQrAccessPass(passId);
                    await loadWorkspaceData(user);
                  }}
                  onDeletePass={async (passId) => {
                    if (!user) return;
                    await deleteQrAccessPass(passId);
                    await loadWorkspaceData(user);
                  }}
                  onEnsureThreeGroups={async () => {
                    if (!user) return;
                    await ensureAllThreeLevelGroups(user.uid, isAdmin);
                    await loadWorkspaceData(user);
                  }}
                />
              )}

              {currentTab === 'notes' && (
                <DailyNotesView
                  classes={classes}
                  students={students}
                  dailyNotes={dailyNotes}
                  selectedStudent={selectedStudent}
                  isTeacherMode={isTeacherMode}
                  isAdmin={isAdmin}
                  assignedClassId={teacherProfile?.assignedClassId}
                  onSelectStudent={(stuId) => setSelectedStudentId(stuId)}
                  onSaveNote={async (stu, input, existingNote) => {
                    if (!user) return;
                    const authorName =
                      teacherProfile?.name || user.displayName || user.email || 'Guru Kelas';
                    await saveDailyLearningNote(user.uid, authorName, stu, input, existingNote);
                    await loadWorkspaceData(user);
                  }}
                  onDeleteNote={async (noteId) => {
                    if (!user) return;
                    await removeDailyLearningNote(noteId);
                    await loadWorkspaceData(user);
                  }}
                  onOpenReportEditor={(stu) => {
                    setSelectedStudentId(stu.id);
                    const existing = reports.find((r) => r.studentId === stu.id);
                    setReportEditorTarget({ student: stu, existing });
                  }}
                />
              )}

              {currentTab === 'attendance' && (
                <AttendanceRecapView
                  classes={classes}
                  students={students}
                  attendanceRecords={attendanceRecords}
                  isTeacherMode={isTeacherMode}
                  isAdmin={isAdmin}
                  assignedClassId={teacherProfile?.assignedClassId}
                  onSaveDailyAttendance={async (monthKey, dayOfMonth, entries) => {
                    if (!user) return;
                    await saveDailyClassAttendance(user.uid, monthKey, dayOfMonth, entries);
                    await loadWorkspaceData(user);
                  }}
                  onSaveMonthlySummary={async (stu, monthKey, input, existingRecord) => {
                    if (!user) return;
                    await saveMonthlyAttendanceSummary(user.uid, stu, monthKey, input, existingRecord);
                    await loadWorkspaceData(user);
                  }}
                />
              )}

              {currentTab === 'notifications' && (
                <NotificationPanel
                  notifications={visibleNotifications}
                  onMarkRead={async (id) => {
                    await markNotificationRead(id);
                  }}
                  onSelectNotification={(item) => {
                    setSelectedStudentId(item.studentId);
                    if (!item.isRead) {
                      void markNotificationRead(item.id);
                    }
                    setActiveTab(item.type === 'assessment_new' ? 'overview' : 'report');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Assessment Modal */}
      {assessmentTargetStudent && user && (
        <AssessmentModal
          student={assessmentTargetStudent}
          onClose={() => setAssessmentTargetStudent(null)}
          onSave={async (input) => {
            await addAssessmentWithNotification(user.uid, assessmentTargetStudent, input);
            await loadWorkspaceData(user);
          }}
        />
      )}

      {/* Report Editor Modal */}
      {reportEditorTarget && user && (
        <ReportEditorModal
          student={reportEditorTarget.student}
          classGroup={classes.find((c) => c.id === reportEditorTarget.student.classId)}
          existingReport={reportEditorTarget.existing}
          dailyNotes={dailyNotes.filter((n) => n.studentId === reportEditorTarget.student.id)}
          onClose={() => setReportEditorTarget(null)}
          onSave={async (data, notifyParent) => {
            await saveReportCard(
              user.uid,
              reportEditorTarget.student,
              data,
              reportEditorTarget.existing,
              notifyParent
            );
            await loadWorkspaceData(user);
            setSelectedStudentId(reportEditorTarget.student.id);
            setActiveTab('report');
          }}
        />
      )}
    </div>
  );
}
