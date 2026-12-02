import React from 'react';
import { PlusCircle } from 'lucide-react';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ currentPath, onNavigate }) => {
  const scrollToSection = (sectionId: string) => {
    if (currentPath !== '/') {
      onNavigate('/');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#102C54] whitespace-nowrap shrink-0"
        >
          আনসার ও ভিডিপি প্রস্তুতি
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className={`hover:text-[#102C54] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPath === '/' ? 'text-[#102C54] font-semibold' : ''
            }`}
          >
            হোম
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('subjects-section')}
            className="hover:text-[#102C54] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            বিষয়সমূহ
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('recent-tests-section')}
            className="hover:text-[#102C54] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            সাম্প্রতিক টেস্ট
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('instructions-section')}
            className="hover:text-[#102C54] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            নির্দেশিকা
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('/create')}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-lg bg-[#16834A] text-white text-xs sm:text-sm font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>নতুন মডেল টেস্ট</span>
          </button>
        </div>
      </div>
    </header>
  );
};
