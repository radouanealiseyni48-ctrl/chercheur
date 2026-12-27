import type { PlatformSettings } from '../types';
import { BrandMark } from './BrandMark';

interface StudentHeaderProps {
  settings: PlatformSettings;
  activeView: 'register' | 'track';
  onNavigate: (view: 'register' | 'track') => void;
}

export function StudentHeader({
  settings,
  activeView,
  onNavigate,
}: StudentHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('register')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark
            logoDataUrl={settings.logoDataUrl}
            platformName={settings.platformName}
            size="sm"
          />
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#0F1E33] whitespace-nowrap">
            {settings.platformName}
          </span>
        </button>

        {/* Student-only navigation links (no admin entry visible to students) */}
        <nav
          className="flex items-center gap-5 sm:gap-6 text-sm font-medium shrink-0"
          aria-label="Navigation principale"
        >
          <button
            type="button"
            onClick={() => onNavigate('register')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeView === 'register'
                ? 'text-[#0F1E33] font-semibold underline decoration-[#1D4ED8] decoration-2 underline-offset-8'
                : 'text-slate-600 hover:text-[#0F1E33]'
            }`}
          >
            Inscription
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeView === 'track'
                ? 'text-[#0F1E33] font-semibold underline decoration-[#1D4ED8] decoration-2 underline-offset-8'
                : 'text-slate-600 hover:text-[#0F1E33]'
            }`}
          >
            Suivi
          </button>
        </nav>
      </div>
    </header>
  );
}
