/// <reference types="node" />
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const CATEGORY_GUIDE: Record<string, { title: string; focus: string }> = {
  agama: {
    title: '01. Nilai Agama dan Budi Pekerti',
    focus:
      'pembiasaan doa harian, praktik ibadah sesuai usia (mis. wudhu/shalat/ucap syukur), menjaga kebersihan & kesehatan diri, menyayangi makhluk ciptaan Tuhan, serta sopan santun dan saling menghargai.',
  },
  jati_diri: {
    title: '02. Jati Diri',
    focus:
      'pengenalan & pengelolaan emosi, rasa percaya diri, kepatuhan terhadap kesepakatan kelas, kemandirian, koordinasi motorik kasar (berlari, melompat, keseimbangan), dan motorik halus (menggunting, menempel, memegang alat tulis).',
  },
  literasi_stem: {
    title:
      '03. Dasar-dasar Literasi & Matematika, Sains, Teknologi, Rekayasa dan Seni',
    focus:
      'minat baca & bercerita, mengenal huruf/simbol kata, konsep pramatematika (berhitung, pola, bentuk, ukuran), rasa ingin tahu dalam eksperimen sains sederhana, penggunaan alat teknologi sederhana, rekayasa/konstruksi balok, serta ekspresi karya seni.',
  },
  teacher_reflection: {
    title: 'Refleksi Guru',
    focus:
      'ringkasan menyeluruh perkembangan anak selama satu semester, apresiasi atas kemajuan belajar, dukungan kolaborasi dengan orang tua di rumah, dan harapan positif menyambut tahap belajar berikutnya.',
  },
};

const LEVEL_GUIDE: Record<string, string> = {
  BB: 'BB (Belum Berkembang): Anak masih membutuhkan bimbingan, contoh langsung, dan pendampingan penuh dari guru dalam melakukan kegiatan.',
  MB: 'MB (Mulai Berkembang): Anak mulai menunjukkan ketertarikan dan mampu mencoba kegiatan dengan sesekali diingatkan atau diarahkan ringan oleh guru.',
  BSH: 'BSH (Berkembang Sesuai Harapan): Anak telah mampu melakukan kegiatan secara konsisten dan mandiri sesuai harapan tahapan usianya.',
  BSB: 'BSB (Berkembang Sangat Baik): Anak menunjukkan capaian melampaui harapan usianya, sangat mandiri, konsisten, bahkan mampu menjadi teladan atau membantu teman.',
};

interface NoteInput {
  observedDate?: string;
  category?: string;
  level?: string;
  activityTitle?: string;
  observation?: string;
}

interface ComposeReportRequestBody {
  mode?: string;
  category?: string;
  level?: string;
  allLevels?: {
    agama?: string;
    jatiDiri?: string;
    literasiStem?: string;
  };
  studentName?: string;
  nickname?: string;
  className?: string;
  ageLabel?: string;
  semesterLabel?: string;
  currentNarrative?: string;
  currentSummary?: string;
  dailyNotes?: NoteInput[];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/compose-report', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY belum terkonfigurasi pada server.',
      });
      return;
    }

    const body = (req.body || {}) as ComposeReportRequestBody;
    const mode = body.mode === 'complete' ? 'complete' : 'compose';
    const category = typeof body.category === 'string' && body.category in CATEGORY_GUIDE
      ? body.category
      : '';
    const level = typeof body.level === 'string' && body.level in LEVEL_GUIDE
      ? body.level
      : 'BSH';

    if (!category) {
      res.status(400).json({ error: 'Kategori raport tidak valid.' });
      return;
    }

    const studentName = String(body.studentName || 'Ananda').trim().slice(0, 120);
    const nickname = String(body.nickname || studentName.split(' ')[0] || 'Ananda').trim().slice(0, 60);
    const className = String(body.className || 'PAUD').trim().slice(0, 80);
    const ageLabel = String(body.ageLabel || '4 – 5 tahun').trim().slice(0, 40);
    const semesterLabel = String(body.semesterLabel || 'Semester 2').trim().slice(0, 60);
    const currentNarrative = String(body.currentNarrative || '').trim().slice(0, 4000);
    const currentSummary = String(body.currentSummary || '').trim().slice(0, 1500);
    const notes = Array.isArray(body.dailyNotes) ? body.dailyNotes.slice(0, 20) : [];

    if (mode === 'complete' && !currentNarrative && !currentSummary) {
      res.status(400).json({
        error: 'Tulis minimal beberapa kata draf terlebih dahulu sebelum menggunakan Lengkapi Kalimat AI.',
      });
      return;
    }

    const categoryInfo = CATEGORY_GUIDE[category];
    const levelDesc = LEVEL_GUIDE[level];

    const notesText =
      notes.length > 0
        ? notes
            .map((n, idx) => {
              const date = String(n.observedDate || '-').slice(0, 20);
              const lvl = String(n.level || '-').slice(0, 10);
              const act = String(n.activityTitle || 'Kegiatan Belajar').slice(0, 120);
              const obs = String(n.observation || '').slice(0, 1000);
              return `${idx + 1}. [${date} | Kategori nilai: ${lvl}] ${act}: ${obs}`;
            })
            .join('\n')
        : 'Belum ada catatan observasi harian khusus; susun narasi yang autentik, hangat, dan realistis sesuai tingkat usia PAUD serta kategori capaian yang dipilih.';

    const allLevelsText = body.allLevels
      ? `Capaian ketiga elemen saat ini: Nilai Agama = ${body.allLevels.agama || 'BSH'}, Jati Diri = ${body.allLevels.jatiDiri || 'BSH'}, Literasi & STEAM = ${body.allLevels.literasiStem || 'BSH'}.`
      : '';

    const taskInstruction =
      mode === 'complete'
        ? category === 'teacher_reflection'
          ? `LENGKAPI DAN SEMPURNAKAN draf Refleksi Guru yang sudah ditulis guru agar menjadi paragraf refleksi penutup raport PAUD yang hangat, tulus, menyemangati orang tua, serta selaras dengan capaian nilai siswa dan catatan harian belajar.`
          : `LENGKAPI DAN SEMPURNAKAN draf kalimat yang sudah mulai ditulis guru di bawah ini agar mengalir rapi, lengkap, profesional, hangat untuk orang tua, serta selaras 100% dengan kategori nilai ${level} dan bukti catatan harian belajar anak.`
        : category === 'teacher_reflection'
          ? `RANGKAI Refleksi Guru yang hangat, apresiatif, dan kolaboratif antara sekolah dan orang tua untuk menutup raport semester PAUD berdasarkan capaian ketiga elemen dan catatan harian anak.`
          : `RANGKAI kalimat narasi capaian pembelajaran raport PAUD dan kesimpulan motivasi penutup berdasarkan kategori nilai ${level} serta catatan observasi harian proses belajar anak.`;

    const prompt = `
Anda adalah guru kelas PAUD berpengalaman di BKB PAUD Pelangi Bangsa yang menyusun Laporan Perkembangan Anak Didik (Kurikulum Merdeka PAUD) dalam Bahasa Indonesia baku yang hangat, positif, ramah orang tua, dan bebas istilah teknis kaku.

Data Anak Didik:
- Nama Lengkap: ${studentName} (Panggilan: Ananda ${nickname})
- Kelompok Belajar: ${className} (Usia ${ageLabel})
- Periode Raport: ${semesterLabel}

Elemen / Bagian Raport: ${categoryInfo.title}
Fokus Elemen: ${categoryInfo.focus}
${category === 'teacher_reflection' ? allLevelsText : `Kategori Nilai Sasaran: ${levelDesc}`}

Catatan Harian Proses Belajar Anak (sebagai acuan konkret):
${notesText}

${currentNarrative ? `Draf Narasi Guru Saat Ini:\n"""${currentNarrative}"""` : 'Draf Narasi Guru Saat Ini: (kosong)'}
${category !== 'teacher_reflection' ? (currentSummary ? `Draf Kesimpulan Penutup Saat Ini:\n"""${currentSummary}"""` : 'Draf Kesimpulan Penutup Saat Ini: (kosong)') : ''}

Tugas Anda:
${taskInstruction}

Aturan Penulisan:
1. Gunakan sapaan yang hangat seperti "Ananda ${nickname}" atau "${nickname}".
2. Pastikan nada dan tingkat kemandirian dalam narasi mencerminkan kategori nilai ${level} secara akurat (misalnya jika BB tekankan bimbingan aktif dan kemajuan kecil yang diapresiasi; jika MB tekankan mulai mampu dengan sedikit arahan; jika BSH tekankan kemandirian sesuai harapan; jika BSB tekankan konsistensi, inisiatif, dan melampaui harapan).
3. Jika ada catatan harian di atas, rujuk aktivitas konkret dari catatan harian tersebut secara alami (tanpa menyebut tanggal mentah seperti "2026-03-12", ubah menjadi narasi kegiatan yang mengalir).
4. Panjang narrative: 1 hingga 2 paragraf padat (sekitar 75–140 kata).
5. Panjang summary: 1–2 kalimat kesimpulan positif & motivasi/dukungan lanjutan yang siap dicetak pada kotak kesimpulan biru di raport (atau string kosong "" jika bagian adalah Refleksi Guru).
6. Jangan gunakan markdown, bullet list, tanda bintang, atau heading di dalam hasil teks.
`.trim();

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah asisten penulis raport Kurikulum Merdeka PAUD berbahasa Indonesia yang hangat, objektif, dan profesional. Selalu keluarkan JSON valid sesuai skema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrative: {
                type: Type.STRING,
                description:
                  'Narasi utama capaian pembelajaran atau refleksi guru (75-140 kata, tanpa markdown).',
              },
              summary: {
                type: Type.STRING,
                description:
                  'Kalimat kesimpulan & motivasi singkat 1-2 kalimat untuk penutup kategori raport. Isi string kosong jika kategori adalah teacher_reflection.',
              },
            },
            required: ['narrative', 'summary'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Model AI tidak mengembalikan teks. Silakan coba lagi.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as { narrative?: string; summary?: string };
      const narrative = String(parsed.narrative || '').trim().slice(0, 4000);
      const summary =
        category === 'teacher_reflection'
          ? ''
          : String(parsed.summary || '').trim().slice(0, 1500);

      if (!narrative) {
        res.status(502).json({
          error: 'Hasil perangkaian kalimat AI kosong. Silakan ulangi.',
        });
        return;
      }

      res.json({ narrative, summary });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat memanggil layanan AI.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
