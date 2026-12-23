
import React, { useState, useRef, useEffect } from 'react';
import { SortOption } from '../../types';
import { MOBILE_CLASSES } from '../../config/mobileTokens';

interface SortSelectorProps {
  activeSort: SortOption;
  onSortChange: (sortOption: SortOption) => void;
  limitToScore?: boolean;
}

const sortOptions: { id: SortOption; label: string }[] = [
  { id: 'score', label: '總分 (Total Score)' },
  { id: 'dailyAvg', label: '日均分 (Daily Avg)' },
  { id: 'lastPlayedAt', label: '最後上線 (Last Online)' },
  { id: 'last1h_count', label: '1H 次數' },
  { id: 'last1h_score', label: '1H 得分' },
  { id: 'last1h_speed', label: '1H 時速' },
  { id: 'last1h_average', label: '1H 平均分' },
  { id: 'last3h_count', label: '3H 次數' },
  { id: 'last3h_score', label: '3H 得分' },
  { id: 'last3h_speed', label: '3H 時速' },
  { id: 'last3h_average', label: '3H 平均分' },
  { id: 'last24h_count', label: '24H 次數' },
  { id: 'last24h_score', label: '24H 得分' },
  { id: 'last24h_speed', label: '24H 時速' },
  { id: 'last24h_average', label: '24H 平均分' },
];

const SortSelector: React.FC<SortSelectorProps> = ({ activeSort, onSortChange, limitToScore = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // 開啟時焦點移到目前的排序方式
  useEffect(() => {
    if (isOpen) menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"], [role="menuitemradio"]')?.focus();
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    buttonRef.current?.focus();
  };

  const handleMenuKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { close(); return; }
    const items = [...menuRef.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  };

  const visibleOptions = limitToScore 
    ? sortOptions.filter(option => option.id === 'score' || option.id === 'dailyAvg') 
    : sortOptions;

  const currentLabel = sortOptions.find(opt => opt.id === activeSort)?.label || '排序方式';

  return (
    <div
      className="relative w-full sm:w-auto"
      ref={dropdownRef}
      // 焦點離開選單就收起（例如 Tab 到篩選按鈕）
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setIsOpen(false); }}
    >
      <button
        ref={buttonRef}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIsOpen(true); }
          if (e.key === 'Escape') setIsOpen(false);
        }}
        className="w-full sm:w-60 max-sm:min-h-[36px] flex justify-between items-center px-4 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-cyan-500/50 transition-all duration-200 focus:ring-2 focus:ring-cyan-500 focus:outline-none"
      >
        <span className="truncate mr-2">{currentLabel}</span>
        <svg
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-full sm:w-64 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto custom-scrollbar animate-fadeIn">
          <div className="py-1" role="menu" aria-label="排序方式" ref={menuRef} onKeyDown={handleMenuKey}>
            {visibleOptions.map((option) => (
              <button
                key={option.id}
                role="menuitemradio"
                aria-checked={activeSort === option.id}
                tabIndex={-1}
                onClick={() => {
                  onSortChange(option.id);
                  close();
                }}
                className={`w-full text-left px-4 py-2 max-sm:min-h-[36px] ${MOBILE_CLASSES.filter.button} transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-500 ${
                  activeSort === option.id
                    ? 'bg-cyan-50 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-400 border-l-4 border-cyan-500'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SortSelector;
