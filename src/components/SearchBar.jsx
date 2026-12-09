import React, { useState, useMemo } from 'react';
import { Search, X, Calendar, CheckSquare, GraduationCap, ArrowRight } from 'lucide-react';
import Modal from './Modal.jsx';

export default function SearchBar({
  isOpen,
  onClose,
  store,
  onSelectItem
}) {
  const [query, setQuery] = useState('');
  const { activeCourses, activeSessions, activeAssignments, activeExams, courseMap } = store;

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();

    const matchedCourses = activeCourses
      .filter((c) => c.name.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q)))
      .map((c) => ({ type: 'course', id: c.id, title: c.name, subtitle: `${c.code || ''} • Room ${c.room || 'TBA'}`, data: c }));

    const matchedTasks = activeAssignments
      .filter((a) => a.title.toLowerCase().includes(q) || (a.notes && a.notes.toLowerCase().includes(q)))
      .map((a) => ({
        type: 'task',
        id: a.id,
        title: a.title,
        subtitle: `Task • ${courseMap.get(a.courseId)?.name || 'General'} • Due ${a.dueDate}`,
        data: a
      }));

    const matchedExams = activeExams
      .filter((e) => e.title.toLowerCase().includes(q) || (e.room && e.room.toLowerCase().includes(q)))
      .map((e) => ({
        type: 'exam',
        id: e.id,
        title: e.title,
        subtitle: `Exam • ${courseMap.get(e.courseId)?.name || ''} • ${e.date}`,
        data: e
      }));

    return [...matchedCourses, ...matchedTasks, ...matchedExams];
  }, [query, activeCourses, activeAssignments, activeExams, courseMap]);

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Search schedule">
      <div className="space-y-4">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-3 text-[#6B6B6B] dark:text-[#9A9A9A]" />
          <input
            type="text"
            autoFocus
            placeholder="Search classes, rooms, tasks, or exams..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
          />
        </div>

        {query.trim() && (
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] max-h-72 overflow-y-auto">
            {results.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                No matching results found.
              </div>
            ) : (
              results.map((res) => (
                <div
                  key={`${res.type}-${res.id}`}
                  onClick={() => {
                    onSelectItem(res);
                    onClose();
                  }}
                  className="py-3 px-1 flex items-center justify-between cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-sm text-black dark:text-white truncate">
                      {res.title}
                    </div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] truncate">
                      {res.subtitle}
                    </div>
                  </div>
                  <ArrowRight size={16} className="text-[#6B6B6B] flex-shrink-0" />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
