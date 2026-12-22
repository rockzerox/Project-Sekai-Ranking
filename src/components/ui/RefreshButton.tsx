import React from 'react';
import { RefreshCw } from 'lucide-react';
import { UI_TEXT } from '../../config/uiText';

interface RefreshButtonProps {
    onClick: () => void;
    busy: boolean;
    failed: boolean;
    className?: string;
}

const RefreshButton: React.FC<RefreshButtonProps> = ({ onClick, busy, failed, className = '' }) => {
    const label = busy ? UI_TEXT.liveRefresh.busy : UI_TEXT.liveRefresh.button;
    return (
        <span className={`inline-flex items-center gap-1 ${className}`}>
            <button
                type="button"
                onClick={onClick}
                disabled={busy}
                aria-label={label}
                title={label}
                className="w-[40px] h-[40px] flex-shrink-0 inline-flex items-center justify-center rounded-full text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50 disabled:cursor-wait disabled:text-cyan-600 dark:disabled:text-cyan-400 transition-colors"
            >
                <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            {failed && (
                <span role="alert" className="text-[10px] sm:text-xs text-rose-500 dark:text-rose-400">
                    {UI_TEXT.liveRefresh.failed}
                </span>
            )}
        </span>
    );
};

export default RefreshButton;
