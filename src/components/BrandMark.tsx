interface BrandMarkProps {
  logoDataUrl?: string;
  platformName?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({
  logoDataUrl,
  platformName = 'M.ZAK',
  size = 'md',
}: BrandMarkProps) {
  const dim =
    size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-sm';

  if (logoDataUrl) {
    return (
      <div
        className={`${dim} shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white flex items-center justify-center`}
      >
        <img
          src={logoDataUrl}
          alt={`Logo ${platformName}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dim} shrink-0 rounded-lg bg-[#0F1E33] text-white font-bold tracking-tight flex items-center justify-center select-none`}
      aria-hidden="true"
    >
      MZ
    </div>
  );
}
