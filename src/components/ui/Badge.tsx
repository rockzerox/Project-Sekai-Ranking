import React from 'react';
import Tip from './Tip';

const TONES = {
  slate: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
  cyan: 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 border-transparent',
  emerald: 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  amber: 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 border-amber-300 dark:border-amber-700',
  rose: 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-700',
  purple: 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-700',
  solidSlate: 'bg-slate-600 text-white border-transparent',
  solidAmber: 'bg-amber-400 text-amber-950 border-transparent',
  solidRose: 'bg-rose-600 text-white border-transparent',
  solidPurple: 'bg-purple-600 text-white border-transparent',
};

const SIZES = {
  /** 字級與粗細由內容決定 */
  inherit: 'px-2 py-0.5',
  xs: 'px-1 py-px text-mini font-bold',
  sm: 'px-1.5 py-0.5 text-mini font-bold',
  md: 'px-1.5 py-0.5 text-tiny font-bold',
  lg: 'px-2 py-0.5 text-xs font-bold',
};

export type BadgeTone = keyof typeof TONES;

interface BadgeProps {
  tone?: BadgeTone;
  size?: keyof typeof SIZES;
  pill?: boolean;
  title?: string;
  className?: string;
  children: React.ReactNode;
}

const Badge: React.FC<BadgeProps> = ({ tone = 'slate', size = 'md', pill = false, title, className = '', children }) => (
  <Tip
    title={title}
    content={title}
    hover={false}
    className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap border ${pill ? 'rounded-full' : 'rounded'} ${SIZES[size]} ${TONES[tone]} ${className}`}
  >
    {children}
  </Tip>
);

export default Badge;
