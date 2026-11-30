import React from 'react';
import {Plus} from 'lucide-react';
import {PWAInstallButton} from './PWAInstallButton';

interface TopBarProps {
  onResetView: () => void;
  onAddFacility: () => void;
  totalCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  onResetView,
  onAddFacility,
  totalCount,
}) => {
  return (
    <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8 shrink-0 z-30">
      {/* Zone 1: Single-line wordmark */}
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onResetView();
        }}
        className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
      >
        Mühafizə Nəzarət
      </a>

      {/* Zone 2: Clean navigation summary */}
      <nav
        aria-label="Əsas naviqasiya"
        className="hidden sm:flex items-center gap-6 text-sm font-medium"
      >
        <button
          type="button"
          onClick={onResetView}
          className="py-1 text-slate-100 border-b-2 border-teal-400 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Obyektlər və Xəritə ({totalCount})
        </button>
      </nav>

      {/* Zone 3: Install & Primary action */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton />
        <button
          type="button"
          onClick={onAddFacility}
          className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Obyekt əlavə et</span>
        </button>
      </div>
    </header>
  );
};
