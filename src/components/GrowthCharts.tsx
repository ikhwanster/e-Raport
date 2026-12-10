import { useMemo, useState } from 'react';
import { TrendingUp, Ruler, Plus } from 'lucide-react';
import { LEVEL_META, scoreToLevel, type AssessmentPoint, type Student } from '../types/raport';

interface GrowthChartsProps {
  student: Student;
  assessments: AssessmentPoint[];
  canAddAssessment?: boolean;
  onAddAssessment?: () => void;
}

type SeriesKey = 'all' | 'agama' | 'jatiDiri' | 'literasi';

const SERIES_CONFIG = {
  agama: {
    label: 'Nilai Agama & Budi Pekerti',
    short: 'Agama & Budi Pekerti',
    color: '#059669',
  },
  jatiDiri: {
    label: 'Jati Diri',
    short: 'Jati Diri',
    color: '#6D28D9',
  },
  literasi: {
    label: 'Literasi, Matematika, Sains & Seni',
    short: 'Literasi & STEM',
    color: '#0284C7',
  },
} as const;

export function GrowthCharts({
  student,
  assessments,
  canAddAssessment = false,
  onAddAssessment,
}: GrowthChartsProps) {
  const [activeSeries, setActiveSeries] = useState<SeriesKey>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [chartTab, setChartTab] = useState<'learning' | 'growth'>('learning');

  const sorted = useMemo(
    () => [...assessments].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate)),
    [assessments]
  );

  const selectedIndex = hoveredIdx !== null && hoveredIdx < sorted.length ? hoveredIdx : sorted.length - 1;
  const activePoint = sorted[selectedIndex];

  const latest = sorted[sorted.length - 1];
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : undefined;

  const avgScore = latest
    ? (latest.agamaScore + latest.jatiDiriScore + latest.literasiStemScore) / 3
    : 0;
  const prevAvg = previous
    ? (previous.agamaScore + previous.jatiDiriScore + previous.literasiStemScore) / 3
    : 0;
  const avgDelta = previous ? avgScore - prevAvg : 0;

  if (sorted.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
          <TrendingUp className="w-5 h-5" />
        </div>
        <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
          Belum Ada Riwayat Penilaian Berkala
        </h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto mb-5">
          Tambahkan catatan penilaian berkala untuk menampilkan grafik perkembangan belajar ananda{' '}
          {student.fullName} dari waktu ke waktu.
        </p>
        {canAddAssessment && onAddAssessment && (
          <button
            type="button"
            onClick={onAddAssessment}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Catat Nilai Periode Pertama
          </button>
        )}
      </div>
    );
  }

  // SVG coordinate space
  const width = 760;
  const height = 270;
  const padLeft = 56;
  const padRight = 28;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (index: number) => {
    if (sorted.length === 1) return padLeft + plotW / 2;
    return padLeft + (index / (sorted.length - 1)) * plotW;
  };

  const getScoreY = (score: number) => {
    // Score domain 1.0 to 4.0
    const clamped = Math.min(4, Math.max(1, score));
    return padTop + ((4 - clamped) / 3) * plotH;
  };

  const buildPolyline = (values: number[]) =>
    values.map((val, i) => `${getX(i).toFixed(1)},${getScoreY(val).toFixed(1)}`).join(' ');

  const minHeight = Math.min(...sorted.map((s) => s.heightCm)) - 3;
  const maxHeight = Math.max(...sorted.map((s) => s.heightCm)) + 3;
  const getHeightY = (cm: number) => {
    const span = Math.max(1, maxHeight - minHeight);
    return padTop + ((maxHeight - cm) / span) * plotH;
  };

  const minWeight = Math.min(...sorted.map((s) => s.weightKg)) - 2;
  const maxWeight = Math.max(...sorted.map((s) => s.weightKg)) + 2;
  const getWeightY = (kg: number) => {
    const span = Math.max(1, maxWeight - minWeight);
    return padTop + ((maxWeight - kg) / span) * plotH;
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Grafik Perkembangan Belajar · {sorted.length} Periode Tercatat
          </p>
          <h3 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
            {student.fullName}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setChartTab('learning')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartTab === 'learning'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Capaian Belajar
            </button>
            <button
              type="button"
              onClick={() => setChartTab('growth')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartTab === 'growth'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              Tinggi & Berat Badan
            </button>
          </div>

          {canAddAssessment && onAddAssessment && (
            <button
              type="button"
              onClick={onAddAssessment}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Nilai
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-5 border-b border-slate-100">
        <div>
          <p className="text-xs text-slate-500">Rata-rata Capaian Terkini</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {avgScore.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">/ 4.00</span>
          </div>
          <p className="text-xs font-medium text-emerald-700 mt-0.5">
            {LEVEL_META[scoreToLevel(avgScore)].label}
            {previous ? ` (${avgDelta >= 0 ? '+' : ''}${avgDelta.toFixed(2)})` : ''}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Nilai Agama & Budi Pekerti</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {latest.agamaScore.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-600">
              {LEVEL_META[scoreToLevel(latest.agamaScore)].shortLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{latest.periodLabel}</p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Jati Diri</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl font-semibold text-violet-700 tabular-nums">
              {latest.jatiDiriScore.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-600">
              {LEVEL_META[scoreToLevel(latest.jatiDiriScore)].shortLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{latest.periodLabel}</p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Literasi, Matematika & Seni</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-2xl font-semibold text-sky-700 tabular-nums">
              {latest.literasiStemScore.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-600">
              {LEVEL_META[scoreToLevel(latest.literasiStemScore)].shortLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{latest.periodLabel}</p>
        </div>
      </div>

      {chartTab === 'learning' ? (
        <div className="pt-5">
          {/* Interactive Series Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { key: 'all', label: 'Semua Elemen' },
                  { key: 'agama', label: 'Agama & Budi Pekerti' },
                  { key: 'jatiDiri', label: 'Jati Diri' },
                  { key: 'literasi', label: 'Literasi & STEM' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveSeries(item.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeSeries === item.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                Agama
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-violet-700 inline-block" />
                Jati Diri
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-sky-600 inline-block" />
                Literasi & STEM
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[540px] h-auto select-none"
              role="img"
              aria-label="Grafik perkembangan nilai tiga elemen PAUD dari waktu ke waktu"
            >
              {/* Horizontal grid lines for BB(1), MB(2), BSH(3), BSB(4) */}
              {[1, 2, 3, 4].map((lvl) => {
                const y = getScoreY(lvl);
                const code = lvl === 1 ? 'BB' : lvl === 2 ? 'MB' : lvl === 3 ? 'BSH' : 'BSB';
                return (
                  <g key={lvl}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={lvl === 1 ? undefined : '4 4'}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[11px] font-mono"
                    >
                      {code} ({lvl})
                    </text>
                  </g>
                );
              })}

              {/* Lines */}
              {(activeSeries === 'all' || activeSeries === 'agama') && sorted.length > 1 && (
                <polyline
                  fill="none"
                  stroke={SERIES_CONFIG.agama.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildPolyline(sorted.map((s) => s.agamaScore))}
                />
              )}
              {(activeSeries === 'all' || activeSeries === 'jatiDiri') && sorted.length > 1 && (
                <polyline
                  fill="none"
                  stroke={SERIES_CONFIG.jatiDiri.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildPolyline(sorted.map((s) => s.jatiDiriScore))}
                />
              )}
              {(activeSeries === 'all' || activeSeries === 'literasi') && sorted.length > 1 && (
                <polyline
                  fill="none"
                  stroke={SERIES_CONFIG.literasi.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildPolyline(sorted.map((s) => s.literasiStemScore))}
                />
              )}

              {/* Vertical guide for selected point */}
              <line
                x1={getX(selectedIndex)}
                y1={padTop}
                x2={getX(selectedIndex)}
                y2={height - padBottom}
                stroke="#CBD5E1"
                strokeDasharray="3 3"
              />

              {/* Data Points + X-axis labels */}
              {sorted.map((pt, idx) => {
                const x = getX(idx);
                const isSelected = idx === selectedIndex;
                return (
                  <g
                    key={pt.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  >
                    <rect
                      x={x - 24}
                      y={padTop}
                      width={48}
                      height={plotH + 24}
                      fill="transparent"
                    />
                    {(activeSeries === 'all' || activeSeries === 'agama') && (
                      <circle
                        cx={x}
                        cy={getScoreY(pt.agamaScore)}
                        r={isSelected ? 5.5 : 4}
                        fill="#FFFFFF"
                        stroke={SERIES_CONFIG.agama.color}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                    )}
                    {(activeSeries === 'all' || activeSeries === 'jatiDiri') && (
                      <circle
                        cx={x}
                        cy={getScoreY(pt.jatiDiriScore)}
                        r={isSelected ? 5.5 : 4}
                        fill="#FFFFFF"
                        stroke={SERIES_CONFIG.jatiDiri.color}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                    )}
                    {(activeSeries === 'all' || activeSeries === 'literasi') && (
                      <circle
                        cx={x}
                        cy={getScoreY(pt.literasiStemScore)}
                        r={isSelected ? 5.5 : 4}
                        fill="#FFFFFF"
                        stroke={SERIES_CONFIG.literasi.color}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                    )}
                    <text
                      x={x}
                      y={height - 16}
                      textAnchor="middle"
                      className={`text-[11px] ${
                        isSelected ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                      }`}
                    >
                      {pt.periodLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      ) : (
        <div className="pt-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <p className="text-xs text-slate-600">
              Pemantauan Antropometri (Tinggi Badan dalam cm & Berat Badan dalam kg)
            </p>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-violet-700 inline-block" />
                Tinggi (cm)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-600 inline-block" />
                Berat (kg)
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[540px] h-auto select-none"
              role="img"
              aria-label="Grafik pertumbuhan tinggi dan berat badan siswa"
            >
              {[0, 0.33, 0.66, 1].map((t, i) => {
                const y = padTop + t * plotH;
                const valCm = Math.round(maxHeight - t * (maxHeight - minHeight));
                const valKg = (maxWeight - t * (maxWeight - minWeight)).toFixed(1);
                return (
                  <g key={i}>
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" strokeDasharray="4 4" />
                    <text x={padLeft - 8} y={y + 4} textAnchor="end" className="fill-violet-700 text-[11px] font-mono">
                      {valCm} cm
                    </text>
                    <text
                      x={width - padRight + 4}
                      y={y + 4}
                      textAnchor="start"
                      className="fill-amber-700 text-[11px] font-mono"
                    >
                      {valKg}kg
                    </text>
                  </g>
                );
              })}

              {sorted.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#6D28D9"
                    strokeWidth="2.5"
                    points={sorted.map((pt, i) => `${getX(i).toFixed(1)},${getHeightY(pt.heightCm).toFixed(1)}`).join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#D97706"
                    strokeWidth="2.5"
                    points={sorted.map((pt, i) => `${getX(i).toFixed(1)},${getWeightY(pt.weightKg).toFixed(1)}`).join(' ')}
                  />
                </>
              )}

              {sorted.map((pt, idx) => {
                const x = getX(idx);
                const isSelected = idx === selectedIndex;
                return (
                  <g
                    key={pt.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  >
                    <circle
                      cx={x}
                      cy={getHeightY(pt.heightCm)}
                      r={isSelected ? 5.5 : 4}
                      fill="#FFFFFF"
                      stroke="#6D28D9"
                      strokeWidth={2.5}
                    />
                    <circle
                      cx={x}
                      cy={getWeightY(pt.weightKg)}
                      r={isSelected ? 5.5 : 4}
                      fill="#FFFFFF"
                      stroke="#D97706"
                      strokeWidth={2.5}
                    />
                    <text
                      x={x}
                      y={height - 16}
                      textAnchor="middle"
                      className={`text-[11px] ${isSelected ? 'fill-slate-900 font-semibold' : 'fill-slate-500'}`}
                    >
                      {pt.periodLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Selected Period Detail Inspector */}
      {activePoint && (
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">{activePoint.periodLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{activePoint.recordedDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                TB {activePoint.heightCm} cm / BB {activePoint.weightKg} kg
              </span>
            </div>
            <p className="text-sm text-slate-700 mt-1">
              {activePoint.note || 'Tidak ada catatan observasi tambahan pada periode ini.'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
            <span className="text-emerald-700">Agama: {activePoint.agamaScore.toFixed(1)}</span>
            <span className="text-violet-700">Jati Diri: {activePoint.jatiDiriScore.toFixed(1)}</span>
            <span className="text-sky-700">Literasi: {activePoint.literasiStemScore.toFixed(1)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
