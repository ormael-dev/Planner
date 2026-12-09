import React from 'react';

export default function CourseBadge({ mark = 'solid', code = '', size = 'md' }) {
  const sizeClasses = {
    sm: 'w-6 h-6 text-xs',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm'
  }[size] || 'w-8 h-8 text-xs';

  const letter = (code || '?').slice(0, 2).toUpperCase();

  // Pattern styling
  const patternClasses = {
    solid: 'bg-black text-white dark:bg-white dark:text-black',
    striped: 'pattern-striped text-black dark:text-white border border-black dark:border-white',
    dotted: 'pattern-dotted text-black dark:text-white border border-black dark:border-white',
    outlined: 'border-2 border-black dark:border-white bg-transparent text-black dark:text-white'
  }[mark] || 'bg-black text-white dark:bg-white dark:text-black';

  return (
    <div
      className={`${sizeClasses} ${patternClasses} rounded-sm flex items-center justify-center font-bold tracking-tighter select-none flex-shrink-0`}
      title={code}
    >
      {mark === 'solid' || mark === 'outlined' ? (
        <span>{letter}</span>
      ) : (
        <span className="bg-white dark:bg-black px-0.5 rounded-xs text-[10px]">
          {letter}
        </span>
      )}
    </div>
  );
}
