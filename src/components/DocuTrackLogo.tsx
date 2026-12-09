import React from 'react';

interface DocuTrackLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showMark?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    bookWidth: 'w-[122px]',
    text: 'text-[15px]',
    pagePad: 'px-2 py-0.5',
    mark: 'w-7 h-7',
  },
  md: {
    bookWidth: 'w-[138px]',
    text: 'text-[17px]',
    pagePad: 'px-2.5 py-0.5',
    mark: 'w-8 h-8',
  },
  lg: {
    bookWidth: 'w-[184px]',
    text: 'text-[24px]',
    pagePad: 'px-3.5 py-1',
    mark: 'w-11 h-11',
  },
};

export const DocuTrackLogo: React.FC<DocuTrackLogoProps> = ({
  size = 'md',
  showMark = false,
  className = '',
}) => {
  const s = SIZE_STYLES[size];

  return (
    <span className={`inline-flex items-center gap-2.5 select-none shrink-0 ${className}`}>
      {showMark && (
        <svg
          viewBox="0 0 64 64"
          className={`${s.mark} shrink-0 drop-shadow-xs`}
          aria-hidden="true"
        >
          <rect x="4" y="4" width="56" height="56" rx="14" fill="#0F172A" />
          {/* Left Open Page */}
          <path
            d="M12 18C18 15 26 16 32 20V47C26 43 18 42 12 45V18Z"
            fill="#FFFDF8"
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          {/* Right Opposite Page */}
          <path
            d="M52 18C46 15 38 16 32 20V47C38 43 46 42 52 45V18Z"
            fill="#F4EFE2"
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <line x1="32" y1="20" x2="32" y2="47" stroke="#64748B" strokeWidth="1.2" />
          <rect x="15" y="25" width="13" height="3.2" rx="1.5" fill="#0F172A" />
          <rect x="36" y="25" width="13" height="3.2" rx="1.5" fill="#2563EB" />
          <path d="M16 33H27M16 38H25M37 33H48M37 38H46" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}

      {/* Open two-page book spread: "Docu" on left open page, "Track" on opposite right page */}
      <span
        data-testid="docutrack-open-book-logo"
        aria-label="DocuTrack"
        className={`inline-flex items-stretch font-docutrack-logo font-bold tracking-tight ${s.text} leading-none`}
      >
        {/* Left Open Book Page ("Docu") */}
        <span
          className={`relative ${s.pagePad} inline-flex items-center justify-center bg-[#FFFDF8] text-[#0F172A] border border-slate-300 dark:border-slate-600 rounded-l-[7px] rounded-tr-[3px] shadow-[inset_-4px_0_7px_rgba(15,23,42,0.08),0_1px_2px_rgba(0,0,0,0.08)]`}
          style={{transform: 'perspective(260px) rotateY(4deg)', transformOrigin: 'right center'}}
        >
          <span>Docu</span>
        </span>

        {/* Center Book Spine Fold */}
        <span
          aria-hidden="true"
          className="w-[3px] self-stretch bg-gradient-to-b from-slate-300 via-slate-500 to-slate-400 dark:from-slate-600 dark:via-slate-800 dark:to-slate-600"
        />

        {/* Opposite Right Open Book Page ("Track") */}
        <span
          className={`relative ${s.pagePad} inline-flex items-center justify-center bg-[#F4EFE3] text-[#0F172A] border border-slate-300 dark:border-slate-600 rounded-r-[7px] rounded-tl-[3px] shadow-[inset_4px_0_7px_rgba(15,23,42,0.08),0_1px_2px_rgba(0,0,0,0.08)]`}
          style={{transform: 'perspective(260px) rotateY(-4deg)', transformOrigin: 'left center'}}
        >
          <span>Track</span>
        </span>
      </span>
    </span>
  );
};
