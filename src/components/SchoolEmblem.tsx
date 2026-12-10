import { useState } from 'react';
import { GraduationCap } from 'lucide-react';

export const SCHOOL_LOGO_PATH = '/assets/aistudio/Logo_PAUD_PNG_3f6470b2.png';

export function SchoolEmblem({ size = 44 }: { size?: number }) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full bg-violet-100 border border-violet-200 flex items-center justify-center text-violet-700"
        aria-label="Logo BKB PAUD Pelangi Bangsa"
      >
        <GraduationCap style={{ width: size * 0.5, height: size * 0.5 }} />
      </div>
    );
  }

  const computedWidth = Math.round(size * (665 / 550));

  return (
    <img
      src={SCHOOL_LOGO_PATH}
      alt="Logo BKB PAUD Pelangi Bangsa"
      width={computedWidth}
      height={size}
      style={{ width: computedWidth, height: size }}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="shrink-0 object-contain select-none"
    />
  );
}
