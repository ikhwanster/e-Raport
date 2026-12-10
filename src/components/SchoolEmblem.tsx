export function SchoolEmblem({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Lambang BKB PAUD Pelangi Bangsa"
      className="shrink-0"
    >
      <circle cx="40" cy="40" r="37" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
      <path d="M14 44C14 29.6406 25.6406 18 40 18C54.3594 18 66 29.6406 66 44" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M18 44C18 31.8497 27.8497 22 40 22C52.1503 22 62 31.8497 62 44" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M22 44C22 34.0589 30.0589 26 40 26C49.9411 26 58 34.0589 58 44" stroke="#22C55E" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M26 44C26 36.268 32.268 30 40 30C47.732 30 54 36.268 54 44" stroke="#3B82F6" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="33" cy="40" r="3.2" fill="#FDE68A" stroke="#475569" strokeWidth="1.2" />
      <circle cx="47" cy="40" r="3.2" fill="#FDE68A" stroke="#475569" strokeWidth="1.2" />
      <path d="M29 52C29 47.5 31 45 33 45C35 45 37 47.5 37 52" fill="#EC4899" />
      <path d="M43 52C43 47.5 45 45 47 45C49 45 51 47.5 51 52" fill="#0EA5E9" />
      <path d="M36 47H44" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="13" y="54" width="54" height="11" rx="3" fill="#7E22CE" />
      <text
        x="40"
        y="61.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="6.2"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        PELANGI BANGSA
      </text>
    </svg>
  );
}
