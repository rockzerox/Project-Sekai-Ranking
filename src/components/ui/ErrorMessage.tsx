
import React from 'react';

interface ErrorMessageProps {
  message: string;
}

const ErrorMessage: React.FC<ErrorMessageProps> = ({ message }) => {
  return (
    <div className="bg-rose-900/30 border border-rose-500 text-rose-300 px-4 py-3 rounded-lg text-center my-10" role="alert">
      <strong className="font-bold">錯誤!</strong>
      <span className="block sm:inline ml-2">{message}</span>
    </div>
  );
};

export default ErrorMessage;
