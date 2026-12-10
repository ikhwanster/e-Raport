import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ensureAllThreeLevelGroups } from './firestoreService';
import { SCHOOL_IDENTITY } from '../types/raport';

/**
 * Populates Firestore with all 3 leveled groups (Bintang, Bulan, Matahari)
 * and the official BKB PAUD Pelangi Bangsa reference data from the Semester 2
 * report card of Yumna Hadika Afra (Kelompok Bulan), along with multi-period
 * longitudinal assessments so progress charts render immediately.
 * Invoked only via explicit user action.
 */
export async function seedReferenceYumnaData(teacherUid: string, parentEmailFallback: string): Promise<void> {
  let currentPath = 'classes';
  try {
    const cleanParentEmail = parentEmailFallback.trim().toLowerCase();

    // Ensure all 3 leveled groups (Bintang, Bulan, Matahari) exist with 3-teacher rosters
    await ensureAllThreeLevelGroups(teacherUid);

    const classId = 'cls_bulan_2025';
    const studentId = 'stu_yumna_afra';
    currentPath = `students/${studentId}`;
    const existingStudent = await getDoc(doc(db, 'students', studentId));
    if (!existingStudent.exists()) {
      await setDoc(doc(db, 'students', studentId), {
        id: studentId,
        classId,
        className: 'Bulan',
        teacherUid,
        fullName: 'Yumna Hadika Afra',
        nickname: 'Yumna',
        ageLabel: '4 – 5 tahun',
        heightCm: 123,
        weightKg: 30,
        parentName: 'Orang Tua / Wali Yumna',
        parentEmail: cleanParentEmail,
        parentUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    currentPath = 'assessments/reports/notifications_batch';
    const batch = writeBatch(db);

    const timeline = [
      {
        id: 'ass_yumna_2025_10',
        periodLabel: 'Okt 2025 (Sem 1)',
        recordedDate: '2025-10-15',
        semester: '1',
        agamaScore: 2.5,
        jatiDiriScore: 2.4,
        literasiStemScore: 2.3,
        heightCm: 119,
        weightKg: 28,
        note: 'Mulai beradaptasi dengan rutinitas berdoa bersama dan mengikuti instruksi kegiatan bermain.',
      },
      {
        id: 'ass_yumna_2025_12',
        periodLabel: 'Des 2025 (Sem 1)',
        recordedDate: '2025-12-18',
        semester: '1',
        agamaScore: 3.0,
        jatiDiriScore: 2.9,
        literasiStemScore: 2.8,
        heightCm: 120,
        weightKg: 28.5,
        note: 'Perkembangan sosial dan antusiasme kegiatan pramembaca berkembang sesuai harapan.',
      },
      {
        id: 'ass_yumna_2026_02',
        periodLabel: 'Feb 2026 (Sem 2)',
        recordedDate: '2026-02-20',
        semester: '2',
        agamaScore: 3.3,
        jatiDiriScore: 3.2,
        literasiStemScore: 3.3,
        heightCm: 121,
        weightKg: 29,
        note: 'Aktif berpartisipasi dalam praktik wudhu, senam irama, dan menulis angka sederhana.',
      },
      {
        id: 'ass_yumna_2026_04',
        periodLabel: 'Apr 2026 (Sem 2)',
        recordedDate: '2026-04-22',
        semester: '2',
        agamaScore: 3.6,
        jatiDiriScore: 3.5,
        literasiStemScore: 3.7,
        heightCm: 122,
        weightKg: 29.5,
        note: 'Antusias dalam eksperimen mencairkan coklat dan berkarya seni dengan bahan lepasan.',
      },
      {
        id: 'ass_yumna_2026_06',
        periodLabel: 'Jun 2026 (Sem 2)',
        recordedDate: '2026-06-26',
        semester: '2',
        agamaScore: 3.8,
        jatiDiriScore: 3.7,
        literasiStemScore: 3.9,
        heightCm: 123,
        weightKg: 30,
        note: 'Menunjukkan perkembangan sangat baik di seluruh elemen capaian pembelajaran Semester 2.',
      },
    ];

    for (const point of timeline) {
      batch.set(doc(db, 'assessments', point.id), {
        ...point,
        studentId,
        classId,
        teacherUid,
        parentEmail: cleanParentEmail,
        parentUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const reportId = 'rep_yumna_sem2_2026';
    batch.set(doc(db, 'reports', reportId), {
      id: reportId,
      studentId,
      classId,
      teacherUid,
      parentEmail: cleanParentEmail,
      parentUid: '',
      schoolName: SCHOOL_IDENTITY.name,
      className: 'Bulan',
      studentName: 'Yumna Hadika Afra',
      ageLabel: '4 – 5 tahun',
      semesterLabel: '2 (Dua) / 2025 – 2026',
      semester: '2',
      academicYear: '2025 – 2026',
      heightCm: 123,
      weightKg: 30,
      teacherName: 'Mariani Hustanti, S.E.',
      teacherNuptk: '-',
      principalName: SCHOOL_IDENTITY.principalName,
      principalNuptk: SCHOOL_IDENTITY.principalNuptk,
      reportCity: 'Jakarta',
      reportDate: '26 Juni 2026',
      agamaNarrative:
        'Alhamdulillah di semester dua di Kelompok Bulan ini ananda Yumna dapat menunjukkan sikap percaya kepada Tuhan Yang Maha Esa, mulai mengenal dan mempraktikkan ajaran pokok sesuai agama dan kepercayaannya dan dapat mengikuti dengan baik gerakan praktik wudhu dan gerakan sholat berjama’ah di sekolah. Alhamdulillah ananda Yumna mampu mengucapkan beberapa doa harian dengan cukup lancar serta menggunakannya dalam kegiatan sehari-hari.\n\nAnanda Yumna berpartisipasi aktif dalam menjaga kebersihan diri dan lingkungan seperti mencuci tangan sebelum dan sesudah makan dan juga sesudah berkegiatan, membuang sampah pada tempatnya serta merapikan kembali peralatan makan dan mainannya sebagai bentuk menunjukkan rasa syukur pada Tuhan Yang Maha Esa.\n\nAnanda Yumna selama di sekolah dapat menunjukkan sikap menghargai teman dan perbedaannya serta dapat berperilaku baik saat bermain bersama. Ananda Yumna menunjukkan sikap menghargai alam dengan cara merawat lingkungan sekitar seperti tidak memetik daun atau bunga di lingkungan sekolah.',
      agamaSummary:
        'Ananda Yumna menunjukkan perkembangan yang baik dalam mengenal dan menerapkan nilai-nilai agama. Ananda Yumna mampu mengucapkan doa-doa harian dengan cukup lancar serta mulai membiasakan diri berdoa ditambah dengan pengenalan dan pembiasaan sholat lima waktu sesuai usianya sehingga dapat menjadi karakter yang lebih baik sesuai dengan ajaran agama. Semangat ananda Yumna.',
      agamaLevel: 'BSB',
      jatiDiriNarrative:
        'Ananda Yumna mulai dapat mengenali, mengekspresikan, dan mengelola emosi diri serta membangun hubungan sosial secara sehat. Di sini terlihat pada saat ananda Yumna mampu menunggu giliran untuk mencuci tangan sebelum atau sesudah makan dan pada saat setelah berkegiatan.\n\nAnanda Yumna dapat menyesuaikan diri dengan lingkungan, aturan, dan norma yang berlaku. Ananda Yumna dapat mengikuti kesepakatan kelas ketika belajar dan bermain, membuat tata tertib serta mentaatinya, terlihat pada kegiatan mengumpulkan daun kering dan memasukkannya ke dalam botol bekas air mineral. Ananda Yumna juga sudah hafal Pancasila.\n\nAnanda Yumna dapat melakukan gerak motorik kasar terlihat saat ananda Yumna melakukan kegiatan bermain “gobak sodor”. Ananda Yumna juga dapat mengikuti gerakan senam irama. Perkembangan motorik halus ananda Yumna cukup bagus terlihat pada saat membuat clay dari bahan sederhana yang telah disediakan.',
      jatiDiriSummary:
        'Perkembangan Jati Diri pada ananda Yumna semakin baik. Dengan dukungan orang tua dan guru, perkembangan jati dirinya dapat terus berkembang dengan baik melalui pengulangan pembiasaan baik yang konsisten sehingga dapat membentuk pribadi yang mandiri, percaya diri, ceria, dan aktif sesuai dengan usianya. Semangat ananda Yumna, good job.',
      jatiDiriLevel: 'BSB',
      literasiNarrative:
        'Ananda Yumna dapat mengenali dan memahami berbagai informasi serta mengkomunikasikan perasaan dan pikiran secara lisan, tulisan, atau menggunakan berbagai media serta membangun percakapan. Pada saat guru memberikan arahan tentang kegiatan yang akan dilaksanakan di sekolah, ananda Yumna menyimaknya dan dapat menjawab pertanyaan sederhana dari guru.\n\nAnanda Yumna menunjukkan minat, kegemaran, dan berpartisipasi dalam kegiatan pramembaca dan pramenulis. Terlihat bahwa ananda Yumna dapat menuliskan angka 11 di papan tulis dan mulai menggunakan konsep pramatematika, seperti menghitung angka, menyebutkan, dan menulisnya.\n\nAnanda Yumna dapat melakukan kegiatan eksperimen sederhana untuk mengetahui perubahan dari coklat blok menjadi coklat cair untuk melapisi kukis kurma, serta menunjukkan kemampuan awal menggunakan teknologi sederhana seperti sikat gigi, gunting, dan kaca pembesar.\n\nAnanda Yumna dapat mengeksplorasi berbagai proses seni, mengekspresikannya, dan mengapresiasi karya seni seperti membuat mobil-mobilan sederhana dari bahan lepasan serta mengikuti senam irama di sekolah dengan sangat baik.',
      literasiSummary:
        'Alhamdulillah, ananda Yumna perkembangannya sangat baik secara fisik, sosial, cerdas dan ceria, mampu mengikuti kegiatan pembelajaran dengan baik serta dapat menjadi pribadi yang menyenangkan sesuai dengan usianya. Semangat ananda Yumna.',
      literasiLevel: 'BSB',
      teacherReflection:
        'Ananda Yumna menunjukkan perkembangan yang baik, cerdas, sehat dan ceria, aktif setiap kali mengikuti kegiatan di sekolah. Diharapkan di jenjang berikutnya bisa lebih baik lagi sehingga potensi belajarnya dapat berkembang lebih optimal.',
      parentReflection: '',
      parentSignerName: '',
      sickDays: 2,
      permitDays: 2,
      absentDays: 0,
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifId = 'ntf_yumna_sem2_published';
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      studentId,
      studentName: 'Yumna Hadika Afra',
      teacherUid,
      recipientEmail: cleanParentEmail,
      recipientRole: 'parent',
      type: 'report_published',
      title: 'Raport Semester 2 Terbit: Yumna Hadika Afra',
      message:
        'Raport Semester 2 TA 2025 – 2026 Kelompok Bulan telah diterbitkan oleh Ibu Mariani Hustanti, S.E. Silakan tinjau grafik perkembangan, unduh PDF, dan isi Refleksi Orang Tua.',
      relatedId: reportId,
      isRead: false,
      createdByUid: teacherUid,
      createdAt: serverTimestamp(),
    });

    const sampleNotes = [
      {
        id: 'dnote_yumna_agama_1',
        observedDate: '2026-03-11',
        semester: '2',
        category: 'agama',
        level: 'BSB',
        activityTitle: 'Praktik Wudhu & Doa Harian',
        observation:
          'Yumna mengikuti urutan gerakan wudhu dengan tertib dan melafalkan doa sebelum makan serta doa belajar dengan lancar tanpa perlu diingatkan.',
      },
      {
        id: 'dnote_yumna_jati_1',
        observedDate: '2026-04-08',
        semester: '2',
        category: 'jati_diri',
        level: 'BSB',
        activityTitle: 'Permainan Gobak Sodor & Clay',
        observation:
          'Yumna sabar menunggu giliran mencuci tangan, menaati aturan permainan gobak sodor bersama teman, dan membentuk clay menjadi buah-buahan dengan koordinasi jari yang rapi.',
      },
      {
        id: 'dnote_yumna_lit_1',
        observedDate: '2026-05-14',
        semester: '2',
        category: 'literasi_stem',
        level: 'BSB',
        activityTitle: 'Eksperimen Mencairkan Coklat & Loose Parts',
        observation:
          'Yumna antusias mengamati perubahan coklat blok menjadi cair, menuliskan angka 11 di papan tulis, dan merangkai mobil-mobilan dari bahan lepasan.',
      },
    ];

    for (const note of sampleNotes) {
      batch.set(doc(db, 'dailyNotes', note.id), {
        ...note,
        studentId,
        studentName: 'Yumna Hadika Afra',
        classId,
        className: 'Bulan',
        teacherUid,
        teacherName: 'Mariani Hustanti, S.E.',
        parentEmail: cleanParentEmail,
        parentUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, currentPath);
  }
}
