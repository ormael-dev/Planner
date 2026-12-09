import React from 'react';

export default function EmptyState({ icon: Icon, title, description, actionText, onAction }) {
  return (
    <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-full border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center mb-4 text-[#6B6B6B] dark:text-[#9A9A9A]">
          <Icon size={24} strokeWidth={1.5} />
        </div>
      )}
      <h3 className="text-base font-bold text-black dark:text-white mb-1">
        {title}
      </h3>
      {description && (
        <p className="text-sm text-[#6B6B6B] dark:text-[#9A9A9A] max-w-xs mb-4">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-medium hover:opacity-90 active:scale-95 transition-transform"
        >
          {actionText}
        </button>
      )}
    </div>
  );
}
