interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="brandBg" x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2584FF" />
          <stop offset="100%" stopColor="#0B5ED7" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="url(#brandBg)" />
      <rect x="140" y="108" width="232" height="296" rx="40" fill="#FFFFFF" />
      <rect x="195" y="206" width="26" height="76" rx="13" fill="#1677FF" fillOpacity="0.72" />
      <rect x="243" y="172" width="26" height="144" rx="13" fill="#0958D9" />
      <rect x="291" y="196" width="26" height="96" rx="13" fill="#1677FF" fillOpacity="0.86" />
      <rect x="184" y="346" width="96" height="14" rx="7" fill="#CBD5E1" />
      <circle cx="316" cy="353" r="9" fill="#1677FF" />
    </svg>
  );
}
