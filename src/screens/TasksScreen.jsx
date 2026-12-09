import React, { useState, useMemo } from 'react';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Calendar,
  AlertCircle,
  Clock,
  Filter,
  CheckCircle2
} from 'lucide-react';
import { formatDateISO, formatHumanDate, isDueThisWeek, isPastDate } from '../lib/dates.js';
import CourseBadge from '../components/CourseBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Modal from '../components/Modal.jsx';

export default function TasksScreen({
  store,
  onShowSnackbar
}) {
  const {
    activeCourses,
    activeAssignments,
    courseMap,
    actions
  } = store;

  // Filter: 'all' | 'today' | 'week' | 'done'
  const [filter, setFilter] = useState('all');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  // Form states
  const [form, setForm] = useState({
    title: '',
    courseId: '',
    dueDate: formatDateISO(),
    priority: 'normal', // 'low' | 'normal' | 'high'
    notes: '',
    done: false
  });

  const todayISO = formatDateISO();

  // Filtered assignments
  const filteredTasks = useMemo(() => {
    return activeAssignments.filter((task) => {
      if (filter === 'done') return task.done;
      if (task.done && filter !== 'all') return false;

      if (filter === 'today') {
        return task.dueDate === todayISO;
      }
      if (filter === 'week') {
        return isDueThisWeek(task.dueDate);
      }
      return true; // 'all'
    }).sort((a, b) => {
      // Unfinished first, then by date, high priority first
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.priority === 'high' && b.priority !== 'high') return -1;
      if (b.priority === 'high' && a.priority !== 'high') return 1;
      return (a.dueDate || '').localeCompare(b.dueDate || '');
    });
  }, [activeAssignments, filter, todayISO]);

  const handleOpenAdd = () => {
    setEditingTask(null);
    setForm({
      title: '',
      courseId: activeCourses[0]?.id || '',
      dueDate: formatDateISO(),
      priority: 'normal',
      notes: '',
      done: false
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setForm({
      title: task.title,
      courseId: task.courseId || activeCourses[0]?.id || '',
      dueDate: task.dueDate || formatDateISO(),
      priority: task.priority || 'normal',
      notes: task.notes || '',
      done: task.done || false
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    await actions.saveAssignment({
      ...form,
      id: editingTask ? editingTask.id : undefined
    });
    setIsModalOpen(false);
  };

  const handleDelete = async (task) => {
    if (confirm(`Delete assignment "${task.title}"?`)) {
      const deleted = await actions.deleteAssignment(task.id);
      onShowSnackbar('Assignment deleted', 'Undo', () => {
        actions.saveAssignment(deleted);
      });
      setIsModalOpen(false);
    }
  };

  const filterTabs = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This week' },
    { id: 'done', label: 'Done' }
  ];

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Tasks
          </h1>
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            {activeAssignments.filter((a) => !a.done).length} pending assignments
          </p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="text-xs font-bold px-3 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg hover:opacity-90 active:scale-95 transition-transform"
        >
          + Add task
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex space-x-1 p-1 bg-[#F5F5F5] dark:bg-[#151515] rounded-xl overflow-x-auto">
        {filterTabs.map((tab) => {
          const isSelected = filter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap touch-target flex items-center justify-center ${
                isSelected
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-[#6B6B6B] dark:text-[#9A9A9A] hover:text-black dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description={
            filter === 'done'
              ? 'No completed tasks yet.'
              : 'You have no tasks matching this filter. Add one to stay on track.'
          }
          actionText="+ Add task"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
          {filteredTasks.map((task) => {
            const course = courseMap.get(task.courseId);
            const isOverdue = !task.done && task.dueDate && task.dueDate < todayISO;
            const isDueToday = !task.done && task.dueDate === todayISO;

            return (
              <div
                key={task.id}
                onClick={() => handleOpenEdit(task)}
                className={`py-3.5 px-1 flex items-start space-x-3 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
                  task.done ? 'opacity-50 line-through' : ''
                }`}
              >
                {/* Checkbox button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.toggleAssignment(task.id);
                  }}
                  className="mt-0.5 w-6 h-6 rounded-md border-2 border-black dark:border-white flex items-center justify-center flex-shrink-0 touch-target"
                  aria-label={task.done ? 'Mark incomplete' : 'Mark done'}
                >
                  {task.done && <CheckCircle2 size={16} />}
                </button>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`text-sm tracking-tight text-black dark:text-white ${
                        task.priority === 'high' ? 'font-bold' : 'font-medium'
                      }`}
                    >
                      {task.title}
                    </span>

                    {task.priority === 'high' && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 border border-black dark:border-white rounded-xs">
                        High
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2 flex-wrap">
                    {course && (
                      <span className="font-medium text-black dark:text-white">
                        {course.name}
                      </span>
                    )}

                    {task.dueDate && (
                      <span
                        className={`${
                          isOverdue
                            ? 'font-bold underline text-black dark:text-white'
                            : isDueToday
                            ? 'font-bold'
                            : ''
                        }`}
                      >
                        • {isOverdue ? `Overdue (${task.dueDate})` : isDueToday ? 'Due today' : formatHumanDate(task.dueDate)}
                      </span>
                    )}
                  </div>

                  {task.notes && (
                    <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-1 line-clamp-1">
                      {task.notes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Add / Edit Task */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTask ? 'Edit task' : 'Add task'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Title
            </label>
            <input
              type="text"
              placeholder="e.g. Read Chapter 4 & finish problem set"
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
                None / General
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
                Due date
              </label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Priority
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
              >
                <option value="low" className="text-black dark:text-white bg-white dark:bg-black">Low</option>
                <option value="normal" className="text-black dark:text-white bg-white dark:bg-black">Normal</option>
                <option value="high" className="text-black dark:text-white bg-white dark:bg-black">High (bold)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              placeholder="Add submission links, partner info, or rubric details..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
            />
          </div>

          <div className="pt-3 flex items-center justify-between">
            {editingTask ? (
              <button
                type="button"
                onClick={() => handleDelete(editingTask)}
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
              Save task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
