import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { SCHOOL_IDENTITY, buildQrLoginUrl, type QrAccessPass } from '../types/raport';

const LOGO_SRC = '/assets/aistudio/Logo_PAUD_PNG_3f6470b2.png';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
  showLogo?: boolean;
  darkColor?: string;
  lightColor?: string;
  className?: string;
}

export function QrCodeMatrix({
  value,
  size = 220,
  showLogo = true,
  darkColor = '#0F172A',
  lightColor = '#FFFFFF',
  className = '',
}: QrCodeMatrixProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    let cancelled = false;

    const draw = async () => {
      try {
        setRenderError(false);
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        await QRCode.toCanvas(canvas, value, {
          width: Math.round(size * dpr),
          margin: 2,
          errorCorrectionLevel: 'H',
          color: {
            dark: darkColor,
            light: lightColor,
          },
        });
        if (cancelled) return;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;

        if (showLogo) {
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (cancelled) return;
            const total = canvas.width;
            const badgeSize = Math.round(total * 0.22);
            const x = Math.round((total - badgeSize) / 2);
            const y = Math.round((total - badgeSize) / 2);
            const pad = Math.round(badgeSize * 0.14);
            const radius = Math.round(badgeSize * 0.22);

            // Clean white square cushion behind center school logo
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.roundRect(x - pad, y - pad, badgeSize + pad * 2, badgeSize + pad * 2, radius);
            ctx.fill();
            ctx.lineWidth = Math.max(1, Math.round(dpr * 1.5));
            ctx.strokeStyle = '#E2E8F0';
            ctx.stroke();

            ctx.drawImage(img, x, y, badgeSize, badgeSize);
          };
          img.src = LOGO_SRC;
        }
      } catch {
        if (!cancelled) setRenderError(true);
      }
    };

    void draw();
    return () => {
      cancelled = true;
    };
  }, [value, size, showLogo, darkColor, lightColor]);

  if (renderError) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-500 p-4 text-center ${className}`}
        style={{ width: size, height: size }}
      >
        Gagal memuat kode QR
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label="Kode QR login portal"
      className={`block rounded-md ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function downloadQrPassCardPng(pass: QrAccessPass): Promise<void> {
  const width = 760;
  const height = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Outer card background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Top band
  ctx.fillStyle = '#5B21B6';
  ctx.fillRect(0, 0, width, 168);

  const logo = await loadImage(LOGO_SRC);
  if (logo) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(106, 84, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(logo, 72, 50, 68, 68);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(SCHOOL_IDENTITY.name, 174, 78);

  ctx.fillStyle = '#DDD6FE';
  ctx.font = '500 18px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Kartu Otorisasi Masuk Portal Raport Digital', 174, 112);

  // Role & identity label
  const roleLabel = pass.targetRole === 'teacher' ? 'GURU KELAS TEROTORISASI' : 'ORANG TUA / WALI MURID';
  ctx.fillStyle = '#6D28D9';
  ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(roleLabel, width / 2, 234);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(pass.fullName.slice(0, 32), width / 2, 280);

  ctx.fillStyle = '#475569';
  ctx.font = '500 19px "DM Sans", system-ui, sans-serif';
  const contextLine =
    pass.targetRole === 'teacher'
      ? `Penempatan Kelompok ${pass.className}`
      : `Wali dari ${pass.studentName || 'Peserta Didik'} · Kelompok ${pass.className}`;
  ctx.fillText(contextLine.slice(0, 50), width / 2, 316);

  // QR Frame
  const qrSize = 420;
  const qrX = Math.round((width - qrSize) / 2);
  const qrY = 358;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 20);
  ctx.fill();
  ctx.stroke();

  const qrCanvas = document.createElement('canvas');
  const qrUrl = buildQrLoginUrl(pass.passCode);
  await QRCode.toCanvas(qrCanvas, qrUrl, {
    width: qrSize,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  if (logo) {
    const bSize = 84;
    const bx = Math.round(width / 2 - bSize / 2);
    const by = Math.round(qrY + qrSize / 2 - bSize / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bSize + 20, bSize + 20, 14);
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.drawImage(logo, bx, by, bSize, bSize);
  }

  // Code box
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(pass.passCode, width / 2, 858);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(pass.email.slice(0, 44), width / 2, 896);

  ctx.fillStyle = '#64748B';
  ctx.font = '400 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    'Pindai QR ini atau unggah gambar pada halaman login, lalu masuk dengan email Google di atas.',
    width / 2,
    952
  );

  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 14px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`${SCHOOL_IDENTITY.fullTitle} · NPSN ${SCHOOL_IDENTITY.npsn}`, width / 2, 998);

  const link = document.createElement('a');
  const safeName = pass.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30);
  link.download = `kartu-qr-${pass.targetRole}-${safeName || 'akses'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
