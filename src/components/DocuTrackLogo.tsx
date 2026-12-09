import React from 'react';

interface DocuTrackLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showMark?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    svgClass: 'w-[216px] h-[40px]',
    fontSize: 22.5,
  },
  md: {
    svgClass: 'w-[276px] h-[48px] xl:w-[304px] xl:h-[52px]',
    fontSize: 24,
  },
  lg: {
    svgClass: 'w-[340px] h-[58px]',
    fontSize: 25,
  },
};

export const DocuTrackLogo: React.FC<DocuTrackLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const s = SIZE_STYLES[size];

  return (
    <span className={`inline-flex items-center select-none shrink-0 ${className}`}>
      {/* Elongated Realistic Open-Book Spread in Cool Arctic/Slate Palette */}
      <svg
        data-testid="docutrack-open-book-logo"
        aria-label="DocuTrack"
        role="img"
        viewBox="0 0 340 60"
        className={`${s.svgClass} shrink-0 drop-shadow-[0_2px_6px_rgba(15,23,42,0.18)]`}
      >
        <defs>
          <linearGradient id="logo-cold-cover" x1="0" y1="6" x2="340" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="50%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#1E3A5F" />
          </linearGradient>
          <linearGradient id="logo-cold-page-l" x1="12" y1="8" x2="170" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="78%" stopColor="#EBF2F7" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id="logo-cold-page-r" x1="170" y1="8" x2="328" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBD5E1" />
            <stop offset="22%" stopColor="#E6EEF6" />
            <stop offset="100%" stopColor="#F1F5F9" />
          </linearGradient>
          <linearGradient id="logo-cold-gutter" x1="156" y1="0" x2="184" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#64748B" stopOpacity="0" />
            <stop offset="50%" stopColor="#334155" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#64748B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="logo-cold-ribbon" x1="170" y1="47" x2="170" y2="59" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Elongated Hardcover Binding Board Cradle */}
        <path
          d="M8 12 C8 9 11 7 15 7 L160 9.5 Q170 11.5 180 9.5 L325 7 C329 7 332 9 332 12 L335 47 C335 50 332 52.5 328 52.5 L181 51 Q170 53.5 159 51 L12 52.5 C8 52.5 5 50 5 47 Z"
          fill="url(#logo-cold-cover)"
          stroke="#475569"
          strokeWidth="1.2"
        />

        {/* Layered Fore-Edge Page Stacks */}
        <path
          d="M12 45 C62 41 118 42 169 48 C222 42 278 41 328 45 L326 49 C276 45 220 46 169 51 C118 46 62 45 14 49 Z"
          fill="#94A3B8"
        />
        <path
          d="M13 42.5 C62 38.5 118 39.5 169 46 C222 39.5 278 38.5 327 42.5 L326 46 C276 42 220 43 169 48.5 C118 43 62 42 14 46 Z"
          fill="#CBD5E1"
        />

        {/* Left Stretched Curved Open Page */}
        <path
          d="M15 8 C66 4 120 5.5 170 13 L170 47 C120 39.5 66 38.5 14 43.5 Z"
          fill="url(#logo-cold-page-l)"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        <path
          d="M21 11.5 C68 8.5 118 9.5 164 15"
          stroke="#FFFFFF"
          strokeOpacity="0.88"
          strokeWidth="1.2"
          fill="none"
        />

        {/* Opposite Right Stretched Curved Open Page */}
        <path
          d="M325 8 C274 4 220 5.5 170 13 L170 47 C220 39.5 274 38.5 326 43.5 Z"
          fill="url(#logo-cold-page-r)"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        <path
          d="M319 11.5 C272 8.5 222 9.5 176 15"
          stroke="#FFFFFF"
          strokeOpacity="0.88"
          strokeWidth="1.2"
          fill="none"
        />

        {/* Inner Spine Gutter Shading & Fold Line */}
        <rect x="156" y="11" width="28" height="36" fill="url(#logo-cold-gutter)" />
        <line x1="170" y1="13" x2="170" y2="47" stroke="#475569" strokeWidth="1.2" />

        {/* Cool Sky/Cobalt Bookmark Ribbon Tucked at Spine Bottom */}
        <path d="M165.5 46.5 H174.5 V58 L170 54.5 L165.5 58 Z" fill="url(#logo-cold-ribbon)" />

        {/* Subtle Ruled Folio Lines */}
        <path
          d="M34 36 H142 M198 36 H306"
          stroke="#94A3B8"
          strokeOpacity="0.45"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* "Docu" on Left Open Page */}
        <text
          x="92"
          y="30.5"
          textAnchor="middle"
          fill="#0F172A"
          fontSize={s.fontSize}
          className="font-docutrack-logo"
        >
          Docu
        </text>

        {/* "Track" on Opposite Right Open Page */}
        <text
          x="248"
          y="30.5"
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
