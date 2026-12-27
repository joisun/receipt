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
        <linearGradient id="brandMonoBg" x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#27272A" />
          <stop offset="100%" stopColor="#09090B" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="url(#brandMonoBg)" />
      <rect x="142" y="108" width="228" height="296" rx="38" fill="#FFFFFF" />
      <rect x="196" y="206" width="24" height="76" rx="12" fill="#52525B" />
      <rect x="244" y="172" width="24" height="144" rx="12" fill="#18181B" />
      <rect x="292" y="196" width="24" height="96" rx="12" fill="#3F3F46" />
      <rect x="184" y="346" width="96" height="13" rx="6.5" fill="#D4D4D8" />
      <circle cx="316" cy="352.5" r="8.5" fill="#18181B" />
    </svg>
  );
}
