import React, { useEffect } from 'react';

export default function Snackbar({ message, actionLabel = 'Undo', onAction, onClose, duration = 5000 }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 animate-in slide-in-from-bottom-2 duration-200">
      <div className="bg-black text-white dark:bg-white dark:text-black px-4 py-3 rounded-lg shadow-lg flex items-center justify-between text-sm">
        <span className="font-medium pr-2 truncate">{message}</span>
        {onAction && (
          <button
            onClick={() => {
              onAction();
              onClose();
            }}
            className="text-xs uppercase tracking-wider font-bold underline ml-2 px-2 py-1 rounded-sm touch-target flex items-center"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
