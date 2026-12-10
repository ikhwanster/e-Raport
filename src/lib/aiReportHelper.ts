import type {
  DailyLearningNote,
  DevelopmentalLevel,
  LearningNoteCategory,
} from '../types/raport';

export interface ComposeReportPayload {
  mode: 'compose' | 'complete';
  category: LearningNoteCategory | 'teacher_reflection';
  level: DevelopmentalLevel;
  allLevels?: {
    agama: DevelopmentalLevel;
    jatiDiri: DevelopmentalLevel;
    literasiStem: DevelopmentalLevel;
  };
  studentName: string;
  nickname: string;
  className: string;
  ageLabel: string;
  semesterLabel: string;
  currentNarrative?: string;
  currentSummary?: string;
  dailyNotes: Array<{
    observedDate: string;
    category: string;
    level: string;
    activityTitle: string;
    observation: string;
  }>;
}

export interface ComposeReportResult {
  narrative: string;
  summary: string;
}

export function mapNotesForAi(notes: DailyLearningNote[]) {
  return notes.map((n) => ({
    observedDate: n.observedDate,
    category: n.category,
    level: n.level,
    activityTitle: n.activityTitle,
    observation: n.observation,
  }));
}

export async function requestAiReportComposition(
  payload: ComposeReportPayload
): Promise<ComposeReportResult> {
  const response = await fetch('/api/ai/compose-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    narrative?: string;
    summary?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Gagal menghubungi layanan AI (HTTP ${response.status}).`);
  }

  if (!data.narrative) {
    throw new Error('Respons AI tidak memuat teks narasi.');
  }

  return {
    narrative: data.narrative,
    summary: data.summary || '',
  };
}
