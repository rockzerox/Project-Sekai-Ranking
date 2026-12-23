
import React from 'react';
import { MOBILE_CLASSES } from '../../config/mobileTokens';

interface CollapsibleSectionProps {
  title: React.ReactNode;
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({ title, children, isOpen, onToggle }) => {
  return (
    <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden mb-4 transition-shadow hover:shadow-cyan-500/10">
      <div
        onClick={onToggle}
        className={`w-full flex justify-between items-center p-4 text-left font-bold ${MOBILE_CLASSES.text.sectionTitle} text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer`}
        aria-expanded={isOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return; // 標題裡的按鈕自己處理
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <span className="flex-1 min-w-0 flex items-center gap-2 overflow-hidden max-sm:overflow-visible">{title}</span>
        <svg
          className={`w-6 h-6 transform transition-transform duration-300 ${isOpen ? 'rotate-180' : ''} flex-shrink-0 ml-2`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      <div className={`collapsible-content ${isOpen ? 'open' : ''}`}>
        <div>
          <div className="p-4 border-t border-slate-200 dark:border-slate-700">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CollapsibleSection;
