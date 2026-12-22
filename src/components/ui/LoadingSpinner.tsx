
import React from 'react';

const SIZES = {
  sm: 'w-8 h-8',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
};

interface LoadingSpinnerProps {
  size?: keyof typeof SIZES;
  /** 空字串表示只顯示轉圈 */
  label?: string;
  /** 文字放在轉圈下方 */
  stacked?: boolean;
  className?: string;
  labelClassName?: string;
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'lg',
  label = '載入中...',
  stacked = false,
  className = 'py-20',
  labelClassName = 'text-slate-600 dark:text-slate-300 text-lg',
}) => {
  return (
    <div className={`flex justify-center items-center ${stacked ? 'flex-col gap-3' : 'gap-4'} ${className}`}>
      <div className={`${SIZES[size]} border-4 border-cyan-500 border-t-transparent rounded-full animate-spin`}></div>
      {label && <p className={labelClassName}>{label}</p>}
    </div>
  );
};

export default LoadingSpinner;
