import React from 'react';
import Button from './Button';
import { UI_TEXT } from '../../config/uiText';

interface ErrorMessageProps {
  message: string;
  /** 有給才顯示重試按鈕 */
  onRetry?: () => void;
  className?: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ message, onRetry, className = 'my-10' }) => {
  return (
    <div className={`bg-rose-50 dark:bg-rose-900/30 border border-rose-400 dark:border-rose-500 text-rose-700 dark:text-rose-300 px-4 py-3 rounded-lg text-center ${className}`} role="alert">
      <strong className="font-bold">錯誤!</strong>
      <span className="block sm:inline ml-2">{message}</span>
      {onRetry && (
        <Button size="sm" onClick={onRetry} className="max-sm:min-h-[36px] mt-2 sm:mt-0 sm:ml-3">{UI_TEXT.common.retry}</Button>
      )}
    </div>
  );
};

export default ErrorMessage;
