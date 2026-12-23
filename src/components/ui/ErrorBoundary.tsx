import React, { ErrorInfo, ReactNode } from 'react';
import { UI_TEXT } from '../../config/uiText';
import Button from './Button';

interface Props {
  children?: ReactNode;
  /** 導覽點按次數；錯誤畫面上變動代表使用者想再試一次 */
  retryKey?: number;
}

interface State {
  hasError: boolean;
}

/** 頁面算繪出錯時顯示錯誤畫面；換 key 即重新嘗試 */
class ErrorBoundary extends React.Component<Props, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public componentDidUpdate(prev: Props) {
    if (this.state.hasError && prev.retryKey !== this.props.retryKey) window.location.reload();
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[50vh] p-6 text-center animate-fadeIn">
          <div className="bg-rose-100 dark:bg-rose-900/30 p-4 rounded-full mb-4">
            <svg className="w-12 h-12 text-rose-500 dark:text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">{UI_TEXT.pageError.title}</h2>
          <p className="text-slate-600 dark:text-slate-300 mb-6 max-w-md">{UI_TEXT.pageError.description}</p>
          <Button
            onClick={() => window.location.reload()}
            className="px-6"
          >
            {UI_TEXT.pageError.reload}
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
