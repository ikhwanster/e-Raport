import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  CheckCircle2,
  KeyRound,
  LogIn,
  QrCode,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  SCHOOL_IDENTITY,
  buildQrLoginUrl,
  extractQrCodeFromText,
} from '../types/raport';
import { SchoolEmblem } from './SchoolEmblem';
import { QrCodeMatrix } from './QrCodeMatrix';

interface QrLoginPageProps {
  signingIn: boolean;
  authError: string | null;
  pendingQrCode: string;
  onSetPendingQrCode: (code: string) => void;
  onGoogleSignIn: () => void;
}

const SESSION_TTL_SECONDS = 120;

function makePortalSessionId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) {
    s += alphabet[bytes[i] % alphabet.length];
  }
  return s;
}

export function QrLoginPage({
  signingIn,
  authError,
  pendingQrCode,
  onSetPendingQrCode,
  onGoogleSignIn,
}: QrLoginPageProps) {
  const [sessionId, setSessionId] = useState<string>(() => makePortalSessionId());
  const [secondsLeft, setSecondsLeft] = useState<number>(SESSION_TTL_SECONDS);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualText, setManualText] = useState('');
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isExpired = secondsLeft <= 0 && !pendingQrCode;

  const handleRefreshSessionQr = useCallback(() => {
    setSessionId(makePortalSessionId());
    setSecondsLeft(SESSION_TTL_SECONDS);
    setScanError(null);
  }, []);

  useEffect(() => {
    if (pendingQrCode) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pendingQrCode]);

  const activeQrValue = useMemo(() => {
    if (pendingQrCode) {
      return buildQrLoginUrl(pendingQrCode);
    }
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://paud-pelangi-bangsa.local';
    return `${origin}/?portal=login&sid=${encodeURIComponent(sessionId)}`;
  }, [pendingQrCode, sessionId]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleDecodeQrImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setScanError(null);
    setScanFeedback(null);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Format gambar tidak didukung.'));
        el.src = dataUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung pemindaian gambar.');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);

      if (!decoded?.data) {
        setScanError('Kode QR tidak terbaca pada gambar. Pastikan gambar kartu QR jelas dan tidak terpotong.');
        return;
      }

      const extracted = extractQrCodeFromText(decoded.data);
      if (!extracted || extracted.length < 8) {
        setScanError('Kode QR terdeteksi, namun bukan kode otorisasi resmi BKB PAUD Pelangi Bangsa.');
        return;
      }

      onSetPendingQrCode(extracted);
      setScanFeedback(`Kartu QR terverifikasi siap digunakan: ${extracted}. Silakan lanjutkan masuk dengan Akun Google terdaftar.`);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memindai gambar QR.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setScanError(null);
    setScanFeedback(null);
    const extracted = extractQrCodeFromText(manualText);
    if (!extracted || extracted.length < 8) {
      setScanError('Masukkan kode kartu QR yang valid (contoh: PB-GR-XXXX-XXXX-XXXX atau PB-OT-XXXX-XXXX-XXXX).');
      return;
    }
    onSetPendingQrCode(extracted);
    setShowManualInput(false);
    setManualText('');
    setScanFeedback(`Kode QR siap diverifikasi: ${extracted}. Lanjutkan dengan klik Masuk dengan Akun Google.`);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Calm WhatsApp Web–inspired header band */}
      <div className="bg-violet-800 pb-28 sm:pb-32">
        <header className="max-w-5xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white rounded-full p-1 shrink-0">
              <SchoolEmblem size={32} />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 truncate">
              BKB PAUD Pelangi Bangsa
            </span>
          </div>

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-medium text-violet-900 bg-white hover:bg-violet-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Menghubungkan...' : 'Masuk Portal'}
          </button>
        </header>
      </div>

      {/* Dominant centered WhatsApp Web–style QR Login Card */}
      <main className="flex-1 px-4 sm:px-6 -mt-20 sm:-mt-24 pb-12">
        <div className="max-w-4xl mx-auto space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Column: Step-by-step Instructions & Actions */}
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <p className="text-xs font-medium text-violet-700">
                    {SCHOOL_IDENTITY.fullTitle} · NPSN {SCHOOL_IDENTITY.npsn} · Akreditasi {SCHOOL_IDENTITY.accreditation}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight mt-2 text-balance">
                    Masuk ke Raport Digital Pelangi Bangsa
                  </h1>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Gunakan kartu QR otorisasi dari Admin atau pindai QR di samping untuk masuk ke portal guru dan orang tua murid.
                  </p>
                </div>

                {/* Numbered WhatsApp Web–style Instructions */}
                <ol className="space-y-3 text-sm text-slate-700">
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold text-violet-700 w-5 pt-0.5 shrink-0">
                      1.
                    </span>
                    <span>
                      Pindai <strong>kode QR</strong> di samping atau buka tautan kartu QR aktif yang telah <strong>disetujui Admin</strong> (khusus guru dapat login dari browser masing-masing).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold text-violet-700 w-5 pt-0.5 shrink-0">
                      2.
                    </span>
                    <span>
                      Anda juga dapat mengunggah gambar kartu QR atau memasukkan kode akses (<span className="font-mono text-xs text-slate-900">PB-GR-...</span> / <span className="font-mono text-xs text-slate-900">PB-OT-...</span>).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono text-xs font-bold text-violet-700 w-5 pt-0.5 shrink-0">
                      3.
                    </span>
                    <span>
                      Klik <strong>Masuk dengan Akun Google</strong> menggunakan email terdaftar. Jika guru belum disetujui Admin, ajukan persetujuan langsung setelah masuk.
                    </span>
                  </li>
                </ol>

                {/* Active QR Pass Detected Banner */}
                {pendingQrCode && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-emerald-900">
                          Kode QR Otorisasi Terdeteksi
                        </p>
                        <p className="text-xs font-mono text-emerald-800 mt-0.5 break-all">
                          {pendingQrCode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSetPendingQrCode('');
                        setScanFeedback(null);
                      }}
                      aria-label="Hapus kode QR terdeteksi"
                      className="p-1 text-emerald-700 hover:text-emerald-900 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {scanFeedback && !pendingQrCode && (
                  <p className="text-xs font-medium text-emerald-700">{scanFeedback}</p>
                )}

                {scanError && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                    {scanError}
                  </p>
                )}

                {authError && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                    {authError}
                  </p>
                )}

                {/* Primary & Secondary Auth Actions */}
                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    disabled={signingIn}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    {signingIn
                      ? 'Menghubungkan Akun Google...'
                      : pendingQrCode
                        ? 'Verifikasi QR & Masuk dengan Google'
                        : 'Masuk dengan Akun Google'}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleDecodeQrImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:text-violet-900 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Unggah Gambar Kartu QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualInput((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Masukkan Kode QR Manual
                    </button>
                  </div>

                  {showManualInput && (
                    <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={manualText}
                        onChange={(e) => setManualText(e.target.value)}
                        placeholder="PB-GR-XXXX-XXXX-XXXX atau tautan QR"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Terapkan Kode
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Right Column: Iconic QR Code Stage */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center lg:border-l lg:border-slate-100 lg:pl-10">
                <div className="relative p-4 bg-white border border-slate-200 rounded-xl">
                  <div className={isExpired ? 'blur-[3px] opacity-35 transition-opacity' : 'transition-opacity'}>
                    <QrCodeMatrix
                      value={activeQrValue}
                      size={224}
                      showLogo
                    />
                  </div>

                  {isExpired && (
                    <button
                      type="button"
                      onClick={handleRefreshSessionQr}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-white/75 text-slate-900 hover:bg-white/90 transition-colors"
                    >
                      <span className="w-14 h-14 rounded-full bg-violet-700 text-white flex items-center justify-center">
                        <RefreshCw className="w-6 h-6" />
                      </span>
                      <span className="text-xs font-semibold">Muat Ulang Kode QR</span>
                    </button>
                  )}
                </div>

                <div className="mt-4 text-center space-y-1.5">
                  <p className="text-xs font-medium text-slate-800 flex items-center justify-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-violet-700" />
                    {pendingQrCode
                      ? 'QR Kartu Otorisasi Siap Diverifikasi'
                      : 'Pindai QR untuk Membuka Portal'}
                  </p>
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
                    {pendingQrCode ? (
                      <span className="font-mono text-emerald-700">{pendingQrCode}</span>
                    ) : (
                      <>
                        <span className="font-mono tabular-nums">
                          {isExpired ? 'Kedaluwarsa' : `Sesi ${sessionId} · ${formatCountdown(secondsLeft)}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={handleRefreshSessionQr}
                          className="font-medium text-violet-700 hover:text-violet-900 whitespace-nowrap"
                        >
                          Perbarui QR
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet Bottom Capability Strip inside Login Card */}
            <div className="px-6 sm:px-10 py-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
              <div>
                <strong className="text-slate-900">Persetujuan & QR Admin</strong>
                <span className="block text-slate-500 mt-0.5">
                  QR login guru aktif setelah mendapat persetujuan Admin.
                </span>
              </div>
              <div>
                <strong className="text-slate-900">Raport & Grafik Resmi</strong>
                <span className="block text-slate-500 mt-0.5">
                  Catatan harian, absensi bulanan, dan ekspor PDF A4.
                </span>
              </div>
              <div>
                <strong className="text-slate-900">Akses Terlindungi</strong>
                <span className="block text-slate-500 mt-0.5">
                  Setiap QR hanya aktif untuk email Google yang terdaftar.
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 py-4 text-center text-xs text-slate-500">
        {SCHOOL_IDENTITY.fullTitle} · {SCHOOL_IDENTITY.addressLine1}, {SCHOOL_IDENTITY.addressLine2}
      </footer>
    </div>
  );
}
