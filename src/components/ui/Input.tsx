
import React, { useId } from 'react';

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  onChange: (value: string) => void;
  containerClassName?: string;
}

const Input: React.FC<InputProps> = ({ 
  label, 
  onChange, 
  className = '', 
  containerClassName = '',
  type = 'text',
  ...props 
}) => {
  const autoId = useId();
  const id = props.id ?? autoId;
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  // 同一屬性的 class 不能並列（勝負由 CSS 產生順序決定），呼叫端有給就不加預設值
  const has = (pattern: string) => new RegExp(`(^|\\s)${pattern}(\\s|$)`).test(className);
  const size = has('text-(xs|sm|base|lg|xl)') ? '' : 'text-sm';
  const color = has('text-[a-z]+-\\d+') ? '' : 'text-slate-900';
  const darkColor = has('dark:text-[a-z]+-\\d+') ? '' : 'dark:text-white';

  return (
    <div className={`flex flex-col ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">
          {label}
        </label>
      )}
      <input
        type={type}
        onChange={handleChange}
        className={`
          w-full bg-white dark:bg-slate-800 
          border border-slate-300 dark:border-slate-700 
          ${color} ${darkColor} ${size} rounded-lg 
          focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 
          block p-2.5 outline-none transition-colors
          disabled:bg-slate-100 disabled:text-slate-500 dark:disabled:bg-slate-900
          ${className}
        `}
        {...props}
        id={id}
      />
    </div>
  );
};

export default Input;
