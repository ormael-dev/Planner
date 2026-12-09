import React from 'react';
import { Calendar, Clock, CheckSquare, GraduationCap, MoreHorizontal, BookOpen } from 'lucide-react';

export default function BottomNav({ activeTab, onChangeTab }) {
  const tabs = [
    { id: 'today', label: 'Today', icon: Clock },
    { id: 'timetable', label: 'Schedule', icon: Calendar },
    { id: 'materials', label: 'Materials', icon: BookOpen },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'exams', label: 'Exams', icon: GraduationCap },
    { id: 'more', label: 'More', icon: MoreHorizontal }
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-black/95 backdrop-blur-md border-t border-[#E5E5E5] dark:border-[#262626] z-30 pb-[env(safe-area-inset-bottom,0px)]">
      <div className="max-w-md mx-auto grid grid-cols-6 h-16 items-center px-0.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              className="flex flex-col items-center justify-center h-full w-full touch-target transition-all"
            >
              <div
                className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                  isActive
                    ? 'bg-[#EFEFEF] dark:bg-[#202020] text-black dark:text-white'
                    : 'text-[#6B6B6B] dark:text-[#9A9A9A]'
                }`}
              >
                <Icon size={18} strokeWidth={isActive ? 2.3 : 1.8} />
              </div>
              <span
                className={`text-[10px] mt-0.5 tracking-tight truncate max-w-full px-0.5 ${
                  isActive
                    ? 'font-bold text-black dark:text-white'
                    : 'font-normal text-[#6B6B6B] dark:text-[#9A9A9A]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
