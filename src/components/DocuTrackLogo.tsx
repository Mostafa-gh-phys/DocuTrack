import React from 'react';

interface DocuTrackLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    container: 'rounded-md text-[15px]',
    leftBox: 'px-2.5 py-1.5',
    rightBox: 'px-2.5 py-1.5',
  },
  md: {
    container: 'rounded-lg text-[20px] xl:text-[21px]',
    leftBox: 'px-3 py-1.5 xl:px-3.5 xl:py-2',
    rightBox: 'px-3 py-1.5 xl:px-3.5 xl:py-2',
  },
  lg: {
    container: 'rounded-lg text-[24px]',
    leftBox: 'px-4 py-2',
    rightBox: 'px-4 py-2',
  },
};

export const DocuTrackLogo: React.FC<DocuTrackLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const s = SIZE_STYLES[size];

  return (
    <span
      data-testid="docutrack-wordmark-logo"
      aria-label="DocuTrack"
      role="img"
      className={`inline-flex items-stretch overflow-hidden font-docutrack-logo leading-none select-none shrink-0 border border-black/20 dark:border-white/25 shadow-[0_1px_3px_rgba(15,23,42,0.14)] ${s.container} ${className}`}
    >
      <span className={`inline-flex items-center justify-center bg-black text-white ${s.leftBox}`}>
        Docu
      </span>
      <span className={`inline-flex items-center justify-center bg-sky-400 text-black ${s.rightBox}`}>
        Track
      </span>
    </span>
  );
};
