import React from 'react';
import { PRIMARY_COLORS } from './Button';

export type SegmentTone = 'cyan' | 'pink' | 'purple' | 'emerald';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  /** 選取時的顏色，預設 cyan */
  tone?: SegmentTone;
}

/** 所有分段鈕的尺寸都在這裡定義；手機上一律至少 36px 高 */
const SIZES = {
  xs: 'px-2.5 py-0.5 text-tiny',
  sm: 'px-2.5 py-0.5 text-xs',
  md: 'px-3 py-1 text-xs',
  lg: 'px-4 py-1.5 text-xs',
  xl: 'px-4 py-2 text-sm',
};

const ACTIVE = {
  /** 實心：改變資料呈現方式的切換 */
  solid: {
    cyan: `${PRIMARY_COLORS.base} text-white shadow-sm`,
    pink: 'bg-pink-500 text-white shadow-sm',
    purple: 'bg-purple-600 text-white shadow-sm',
    emerald: 'bg-emerald-600 text-white shadow-sm',
  },
  /** 浮起：切換檢視內容的切換 */
  raised: {
    cyan: 'bg-white dark:bg-slate-700 text-cyan-700 dark:text-cyan-400 shadow-sm',
    pink: 'bg-white dark:bg-slate-700 text-pink-600 dark:text-pink-500 shadow-sm',
    purple: 'bg-white dark:bg-slate-700 text-purple-700 dark:text-purple-400 shadow-sm',
    emerald: 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-sm',
  },
};

const INACTIVE = 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';

interface SegmentedSwitchProps<T extends string | number> {
  options: SegmentOption<NoInfer<T>>[];
  value: T;
  /** 點已選取的項目也會呼叫，供排序方向之類的用途 */
  onChange: (value: NoInfer<T>, event: React.MouseEvent) => void;
  /** 給輔助技術讀的群組名稱 */
  label: string;
  size?: keyof typeof SIZES;
  variant?: keyof typeof ACTIVE;
  className?: string;
  buttonClassName?: string;
}

function SegmentedSwitch<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  variant = 'solid',
  className = '',
  buttonClassName = '',
}: SegmentedSwitchProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 ${className}`}
    >
      {options.map(option => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={event => onChange(option.value, event)}
            className={`inline-flex items-center justify-center gap-2 rounded-md font-bold whitespace-nowrap transition-colors max-sm:min-h-[36px] ${SIZES[size]} ${active ? ACTIVE[variant][option.tone ?? 'cyan'] : INACTIVE} ${buttonClassName}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedSwitch;
