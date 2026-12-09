import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  Plus,
  Trash2,
  Calendar,
  Clock,
  MapPin,
  FileText
} from 'lucide-react';
import { formatDateISO, formatHumanDate, getCountdown } from '../lib/dates.js';
import CourseBadge from '../components/CourseBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Modal from '../components/Modal.jsx';

export default function ExamsScreen({
  store,
  onShowSnackbar
}) {
  const {
    activeCourses,
    activeExams,
    courseMap,
    actions
  } = store;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);

  const [form, setForm] = useState({
    title: '',
    courseId: '',
    date: formatDateISO(),
    time: '09:00',
    room: '',
    notes: ''
  });

  // Sorted exams by date and time
  const sortedExams = useMemo(() => {
    return [...activeExams].sort((a, b) => {
      const dtA = `${a.date}T${a.time || '00:00'}`;
      const dtB = `${b.date}T${b.time || '00:00'}`;
      return dtA.localeCompare(dtB);
    });
  }, [activeExams]);

  const handleOpenAdd = () => {
    setEditingExam(null);
    setForm({
      title: '',
      courseId: activeCourses[0]?.id || '',
      date: formatDateISO(),
      time: '09:00',
      room: activeCourses[0]?.room || '',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (exam) => {
    setEditingExam(exam);
    setForm({
      title: exam.title,
      courseId: exam.courseId || activeCourses[0]?.id || '',
      date: exam.date,
      time: exam.time || '09:00',
      room: exam.room || '',
      notes: exam.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    await actions.saveExam({
      ...form,
      id: editingExam ? editingExam.id : undefined
    });
    setIsModalOpen(false);
    onShowSnackbar(editingExam ? 'Exam updated' : 'Exam scheduled with reminders');
  };

  const handleDelete = async (exam) => {
    if (confirm(`Delete exam "${exam.title}"?`)) {
      const deleted = await actions.deleteExam(exam.id);
      onShowSnackbar('Exam deleted', 'Undo', () => {
        actions.saveExam(deleted);
      });
      setIsModalOpen(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Exams
          </h1>
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            {activeExams.length} upcoming {activeExams.length === 1 ? 'exam' : 'exams'}
          </p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="text-xs font-bold px-3 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg hover:opacity-90 active:scale-95 transition-transform"
        >
          + Add exam
        </button>
      </div>

      {/* Exams List */}
      {sortedExams.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No exams scheduled"
          description="You don't have any exams on your calendar. Add one to set up automatic reminders."
          actionText="+ Add exam"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
          {sortedExams.map((exam) => {
            const course = courseMap.get(exam.courseId);
            const countdown = getCountdown(exam.date, exam.time);

            return (
              <div
                key={exam.id}
                onClick={() => handleOpenEdit(exam)}
                className="py-4 px-1 flex items-start justify-between cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <div className="flex items-start space-x-3 min-w-0">
                  <CourseBadge
                    mark={course?.mark || 'solid'}
                    code={course?.code || ''}
                    size="md"
                  />
                  <div>
                    <h3 className="font-bold text-base text-black dark:text-white">
                      {exam.title}
                    </h3>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2">
                      <span className="font-semibold text-black dark:text-white">
                        {course?.name}
                      </span>
                      <span>• {formatHumanDate(exam.date)} at {exam.time}</span>
                    </div>

                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-1 flex items-center space-x-3">
                      <span>Room {exam.room || 'TBA'}</span>
                      {exam.notes && (
                        <span className="truncate max-w-xs">• {exam.notes}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Countdown pill */}
                <div className="flex-shrink-0 text-right pl-2">
                  <span
                    className={`inline-block text-xs font-bold px-2.5 py-1 rounded-sm border ${
                      countdown.isPast
                        ? 'border-[#E5E5E5] dark:border-[#262626] text-[#6B6B6B]'
                        : 'border-black dark:border-white bg-black text-white dark:bg-white dark:text-black'
                    }`}
                  >
                    {countdown.isPast ? 'Completed' : countdown.text}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Exam */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExam ? 'Edit exam' : 'Add exam'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Title
            </label>
            <input
              type="text"
              placeholder="e.g. Midterm 1: Chapters 1-4"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Course
            </label>
            <select
              value={form.courseId}
              onChange={(e) => setForm({ ...form, courseId: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
            >
              <option value="" className="text-black dark:text-white bg-white dark:bg-black">
                General
              </option>
              {activeCourses.map((c) => (
                <option key={c.id} value={c.id} className="text-black dark:text-white bg-white dark:bg-black">
                  {c.name} ({c.code || 'No code'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Date
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Time
              </label>
              <input
                type="time"
                value={form.time}
                onChange={(e) => setForm({ ...form, time: e.target.value })}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Room
            </label>
            <input
              type="text"
              placeholder="e.g. Hall B / Auditorium"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              placeholder="Allowed materials, formula sheet rules, duration..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
            />
          </div>

          <div className="pt-3 flex items-center justify-between">
            {editingExam ? (
              <button
                type="button"
                onClick={() => handleDelete(editingExam)}
                className="px-3 py-2 text-xs font-bold text-black dark:text-white border border-black dark:border-white rounded-lg flex items-center space-x-1"
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            ) : <div />}

            <button
              type="submit"
              className="px-5 py-2.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-bold hover:opacity-90 active:scale-95 transition-transform"
            >
              Save exam
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
