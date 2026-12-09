import React from 'react';

interface DocuTrackLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showMark?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    svgClass: 'w-[172px] h-[44px]',
    fontSize: 22,
  },
  md: {
    svgClass: 'w-[216px] h-[54px]',
    fontSize: 23.5,
  },
  lg: {
    svgClass: 'w-[276px] h-[68px]',
    fontSize: 24.5,
  },
};

export const DocuTrackLogo: React.FC<DocuTrackLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const s = SIZE_STYLES[size];

  return (
    <span className={`inline-flex items-center select-none shrink-0 ${className}`}>
      {/* Larger Realistic Open-Book Spread in Cool Arctic/Slate Palette */}
      <svg
        data-testid="docutrack-open-book-logo"
        aria-label="DocuTrack"
        role="img"
        viewBox="0 0 264 68"
        className={`${s.svgClass} shrink-0 drop-shadow-[0_2px_6px_rgba(15,23,42,0.18)]`}
      >
        <defs>
          <linearGradient id="logo-cold-cover" x1="0" y1="8" x2="264" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="50%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E3A5F" />
          </linearGradient>
          <linearGradient id="logo-cold-page-l" x1="12" y1="10" x2="132" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="78%" stopColor="#EBF2F7" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id="logo-cold-page-r" x1="132" y1="10" x2="252" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBD5E1" />
            <stop offset="22%" stopColor="#E6EEF6" />
            <stop offset="100%" stopColor="#F1F5F9" />
          </linearGradient>
          <linearGradient id="logo-cold-gutter" x1="120" y1="0" x2="144" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#64748B" stopOpacity="0" />
            <stop offset="50%" stopColor="#334155" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#64748B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="logo-cold-ribbon" x1="132" y1="54" x2="132" y2="67" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Hardcover Binding Board Cradle */}
        <path
          d="M8 14 C8 10.5 11 8 15 8 L124 11 Q132 13 140 11 L249 8 C253 8 256 10.5 256 14 L259 54 C259 57.5 256 60 252 60 L141 58 Q132 61 123 58 L12 60 C8 60 5 57.5 5 54 Z"
          fill="url(#logo-cold-cover)"
          stroke="#475569"
          strokeWidth="1.2"
        />

        {/* Layered Page-Edge Stacks (Fore-Edge Thickness) */}
        <path
          d="M12 52 C48 48 92 49 131 55 C170 49 216 48 252 52 L250 56 C214 52 168 53 131 58 C94 53 48 52 14 56 Z"
          fill="#94A3B8"
        />
        <path
          d="M13 49 C48 45 92 46 131 53 C170 46 216 45 251 49 L250 53 C214 49 168 50 131 56 C94 50 48 49 14 53 Z"
          fill="#CBD5E1"
        />

        {/* Left Curved Open Page */}
        <path
          d="M15 9 C52 5 94 7 132 15 L132 54 C94 46 52 45 14 50 Z"
          fill="url(#logo-cold-page-l)"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        {/* Subtle Page Curl / Rim Highlight on Left */}
        <path
          d="M19 13 C54 10 92 11 127 17"
          stroke="#FFFFFF"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          fill="none"
        />

        {/* Opposite Right Curved Open Page */}
        <path
          d="M249 9 C212 5 170 7 132 15 L132 54 C170 46 212 45 250 50 Z"
          fill="url(#logo-cold-page-r)"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        {/* Subtle Page Curl / Rim Highlight on Right */}
        <path
          d="M245 13 C210 10 172 11 137 17"
          stroke="#FFFFFF"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          fill="none"
        />

        {/* Realistic Inner Spine Gutter Shading & Fold Line */}
        <rect x="120" y="13" width="24" height="41" fill="url(#logo-cold-gutter)" />
        <line x1="132" y1="15" x2="132" y2="54" stroke="#475569" strokeWidth="1.2" />

        {/* Cool Sky/Cobalt Bookmark Ribbon Tucked at Spine Bottom */}
        <path d="M127.5 53.5 H136.5 V66 L132 62.5 L127.5 66 Z" fill="url(#logo-cold-ribbon)" />

        {/* Faint Ruled Micro-Detail Lines */}
        <path
          d="M28 41 H108 M156 41 H236"
          stroke="#94A3B8"
          strokeOpacity="0.45"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* "Docu" on Left Open Page (Preserving Computer Modern Serif / .font-docutrack-logo) */}
        <text
          x="73"
          y="35"
          textAnchor="middle"
          fill="#0F172A"
          fontSize={s.fontSize}
          className="font-docutrack-logo"
        >
          Docu
        </text>

        {/* "Track" on Opposite Right Open Page (Preserving Computer Modern Serif / .font-docutrack-logo) */}
        <text
          x="191"
          y="35"
          textAnchor="middle"
          fill="#0C4A6E"
          fontSize={s.fontSize}
          className="font-docutrack-logo"
        >
          Track
        </text>
      </svg>
    </span>
  );
};
