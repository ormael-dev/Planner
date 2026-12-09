import React, { useState, useMemo } from 'react';
import {
  Plus,
  Copy,
  Trash2,
  Edit2,
  Calendar,
  AlertTriangle,
  Download,
  Check,
  Ban,
  Clock,
  ArrowRight
} from 'lucide-react';
import { DAYS_OF_WEEK, formatDateISO, parseTimeToMinutes, generateICS } from '../lib/dates.js';
import CourseBadge from '../components/CourseBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Modal from '../components/Modal.jsx';

export default function TimetableScreen({
  store,
  onShowSnackbar
}) {
  const {
    activeCourses,
    activeSessions,
    overrides,
    courseMap,
    activeSemester,
    actions
  } = store;

  // Selected Day: 1 (Mon) to 0 (Sun)
  const [selectedDay, setSelectedDay] = useState(() => {
    const today = new Date().getDay();
    return today;
  });

  // Modal states
  const [editingSession, setEditingSession] = useState(null);
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [overrideModalSession, setOverrideModalSession] = useState(null);
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);

  // Form states for Session
  const [sessionForm, setSessionForm] = useState({
    courseId: '',
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '10:30',
    room: ''
  });

  // Form states for Override
  const [overrideForm, setOverrideForm] = useState({
    date: formatDateISO(),
    status: 'cancelled', // cancelled | changed
    newRoom: '',
    newStartTime: '',
    newEndTime: ''
  });

  // Form states for Course
  const [courseForm, setCourseForm] = useState({
    name: '',
    code: '',
    teacher: '',
    room: '',
    mark: 'solid',
    creditHours: 3,
    grade: ''
  });

  // Sessions for selected day
  const daySessions = useMemo(() => {
    return activeSessions
      .filter((s) => s.dayOfWeek === selectedDay)
      .map((session) => {
        const course = courseMap.get(session.courseId);
        const todayISO = formatDateISO();
        const override = overrides.find(
          (o) => o.sessionId === session.id && o.date === todayISO
        );
        return {
          ...session,
          course,
          override,
          startMin: parseTimeToMinutes(override?.newStartTime || session.startTime),
          endMin: parseTimeToMinutes(override?.newEndTime || session.endTime),
          effectiveRoom: override?.newRoom || session.room || course?.room || 'TBA',
          isCancelled: override?.status === 'cancelled',
          isUpdated: override?.status === 'changed'
        };
      })
      .sort((a, b) => a.startMin - b.startMin);
  }, [activeSessions, selectedDay, courseMap, overrides]);

  // Conflict Detection for current selected day
  const scheduleConflicts = useMemo(() => {
    const conflicts = [];
    for (let i = 0; i < daySessions.length; i++) {
      for (let j = i + 1; j < daySessions.length; j++) {
        const a = daySessions[i];
        const b = daySessions[j];
        if (!a.isCancelled && !b.isCancelled) {
          if (a.startMin < b.endMin && a.endMin > b.startMin) {
            conflicts.push({ a, b });
          }
        }
      }
    }
    return conflicts;
  }, [daySessions]);

  // Open Add Session Modal
  const handleOpenAddSession = () => {
    setEditingSession(null);
    setSessionForm({
      courseId: activeCourses.length > 0 ? activeCourses[0].id : 'new',
      dayOfWeek: selectedDay,
      startTime: '09:00',
      endTime: '10:30',
      room: activeCourses[0]?.room || '',
      newCourseName: '',
      newCourseCode: ''
    });
    setIsSessionModalOpen(true);
  };

  const handleEditSession = (session) => {
    setEditingSession(session);
    setSessionForm({
      courseId: session.courseId,
      dayOfWeek: session.dayOfWeek,
      startTime: session.startTime,
      endTime: session.endTime,
      room: session.room || '',
      newCourseName: '',
      newCourseCode: ''
    });
    setIsSessionModalOpen(true);
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    if (parseTimeToMinutes(sessionForm.endTime) <= parseTimeToMinutes(sessionForm.startTime)) {
      alert('End time must be after start time.');
      return;
    }

    let targetCourseId = sessionForm.courseId;

    if (activeCourses.length === 0 || targetCourseId === 'new' || !targetCourseId) {
      if (!sessionForm.newCourseName?.trim()) {
        alert('Please enter a course title.');
        return;
      }
      const createdCourse = await actions.saveCourse({
        name: sessionForm.newCourseName.trim(),
        code: sessionForm.newCourseCode?.trim() || '',
        room: sessionForm.room || '',
        mark: 'solid',
        creditHours: 3
      });
      targetCourseId = createdCourse.id;
    }

    const payload = {
      courseId: targetCourseId,
      dayOfWeek: sessionForm.dayOfWeek,
      startTime: sessionForm.startTime,
      endTime: sessionForm.endTime,
      room: sessionForm.room,
      id: editingSession ? editingSession.id : undefined
    };

    await actions.saveSession(payload);
    setIsSessionModalOpen(false);
    if (onShowSnackbar) {
      onShowSnackbar(editingSession ? 'Class updated' : 'Class registered');
    }
  };

  const handleDuplicateSession = async (session) => {
    const nextDay = (session.dayOfWeek + 1) % 7;
    await actions.saveSession({
      courseId: session.courseId,
      dayOfWeek: nextDay,
      startTime: session.startTime,
      endTime: session.endTime,
      room: session.room
    });
    onShowSnackbar(
      `Duplicated to ${DAYS_OF_WEEK.find((d) => d.id === nextDay)?.short}`
    );
  };

  const handleDeleteSession = async (session) => {
    if (confirm(`Remove this class session from your schedule?`)) {
      const deleted = await actions.deleteSession(session.id);
      onShowSnackbar(`Session deleted`, 'Undo', () => {
        actions.saveSession(deleted);
      });
      setIsSessionModalOpen(false);
    }
  };

  // One-Day Override handlers
  const handleOpenOverride = (session) => {
    setOverrideModalSession(session);
    const existing = overrides.find(
      (o) => o.sessionId === session.id && o.date === formatDateISO()
    );
    if (existing) {
      setOverrideForm({
        date: existing.date,
        status: existing.status,
        newRoom: existing.newRoom || session.room || '',
        newStartTime: existing.newStartTime || session.startTime,
        newEndTime: existing.newEndTime || session.endTime
      });
    } else {
      setOverrideForm({
        date: formatDateISO(),
        status: 'cancelled',
        newRoom: session.room || '',
        newStartTime: session.startTime,
        newEndTime: session.endTime
      });
    }
  };

  const handleSaveOverride = async (e) => {
    e.preventDefault();
    if (!overrideModalSession) return;
    await actions.saveOverride({
      sessionId: overrideModalSession.id,
      date: overrideForm.date,
      status: overrideForm.status,
      newRoom: overrideForm.newRoom,
      newStartTime: overrideForm.newStartTime,
      newEndTime: overrideForm.newEndTime
    });
    setOverrideModalSession(null);
    onShowSnackbar(
      overrideForm.status === 'cancelled'
        ? 'Class cancelled for this date only'
        : 'Class updated for this date only'
    );
  };

  const handleRemoveOverride = async () => {
    if (!overrideModalSession) return;
    await actions.removeOverride(overrideModalSession.id, overrideForm.date);
    setOverrideModalSession(null);
    onShowSnackbar('Restored to regular schedule');
  };

  // Course handlers
  const handleOpenAddCourse = () => {
    setEditingCourse(null);
    setCourseForm({
      name: '',
      code: '',
      teacher: '',
      room: '',
      mark: 'solid',
      creditHours: 3,
      grade: ''
    });
    setIsCourseModalOpen(true);
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.name.trim()) return;

    await actions.saveCourse({
      ...courseForm,
      id: editingCourse ? editingCourse.id : undefined
    });
    setIsCourseModalOpen(false);
  };

  // Export iCalendar (.ics)
  const handleExportICS = () => {
    const icsContent = generateICS({
      courses: activeCourses,
      sessions: activeSessions,
      semester: activeSemester
    });
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${activeSemester?.name || 'Schedule'}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowSnackbar('iCalendar (.ics) schedule exported');
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            Timetable
          </h1>
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            {activeSemester?.name || 'Current schedule'}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={handleExportICS}
            title="Export to Calendar (.ics)"
            className="p-2 border border-[#E5E5E5] dark:border-[#262626] rounded-lg touch-target flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5"
          >
            <Download size={18} />
          </button>
          <button
            onClick={handleOpenAddCourse}
            className="text-xs font-semibold px-3 py-2 border border-[#E5E5E5] dark:border-[#262626] rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center"
          >
            Manage courses
          </button>
        </div>
      </div>

      {/* Day Selector (Mon to Sun, Monday first) */}
      <div className="grid grid-cols-7 gap-1 bg-[#F5F5F5] dark:bg-[#151515] p-1 rounded-xl">
        {DAYS_OF_WEEK.map((d) => {
          const isSelected = selectedDay === d.id;
          const count = activeSessions.filter((s) => s.dayOfWeek === d.id).length;
          return (
            <button
              key={d.id}
              onClick={() => setSelectedDay(d.id)}
              className={`flex flex-col items-center justify-center py-2 rounded-lg transition-colors touch-target ${
                isSelected
                  ? 'bg-black text-white dark:bg-white dark:text-black font-bold'
                  : 'text-[#6B6B6B] dark:text-[#9A9A9A] hover:text-black dark:hover:text-white'
              }`}
            >
              <span className="text-xs">{d.short}</span>
              <span className="text-[10px] mt-0.5 opacity-80">
                {count > 0 ? count : '-'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Schedule Conflict Notice */}
      {scheduleConflicts.length > 0 && (
        <div className="p-3 border border-black dark:border-white rounded-lg flex items-start space-x-2 bg-black/5 dark:bg-white/5 text-xs">
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Schedule Conflict Detected: </span>
            {scheduleConflicts.map(({ a, b }, i) => (
              <span key={i}>
                "{a.course?.name}" overlaps with "{b.course?.name}" at {a.startTime}-{a.endTime}.
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Day Schedule List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-black dark:text-white">
            {DAYS_OF_WEEK.find((d) => d.id === selectedDay)?.name}
          </h2>
          <button
            onClick={handleOpenAddSession}
            className="text-xs font-semibold text-black dark:text-white underline hover:opacity-80"
          >
            + Add class
          </button>
        </div>

        {daySessions.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No classes on this day"
            description="You don't have any classes scheduled for this day."
            actionText="Add a class"
            onAction={handleOpenAddSession}
          />
        ) : (
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
            {daySessions.map((session) => (
              <div
                key={session.id}
                onClick={() => handleEditSession(session)}
                className={`py-3.5 px-1 flex items-start justify-between cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
                  session.isCancelled ? 'opacity-40 line-through' : ''
                }`}
              >
                <div className="flex items-start space-x-3 min-w-0">
                  <CourseBadge
                    mark={session.course?.mark || 'solid'}
                    code={session.course?.code || ''}
                    size="md"
                  />
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-black dark:text-white truncate">
                        {session.course?.name}
                      </span>
                      {session.isCancelled && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-xs bg-black text-white dark:bg-white dark:text-black">
                          Cancelled today
                        </span>
                      )}
                      {session.isUpdated && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-xs border border-black dark:border-white">
                          Updated today
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2">
                      <span className="font-semibold text-black dark:text-white">
                        {session.startTime} - {session.endTime}
                      </span>
                      <span>• Room {session.effectiveRoom}</span>
                      {session.course?.teacher && (
                        <span className="hidden sm:inline">• {session.course.teacher}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div
                  className="flex items-center space-x-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => handleOpenOverride(session)}
                    title="One-day override"
                    className="p-1.5 text-[#6B6B6B] hover:text-black dark:hover:text-white rounded-md touch-target flex items-center justify-center"
                  >
                    <Ban size={16} />
                  </button>
                  <button
                    onClick={() => handleDuplicateSession(session)}
                    title="Duplicate to next day"
                    className="p-1.5 text-[#6B6B6B] hover:text-black dark:hover:text-white rounded-md touch-target flex items-center justify-center"
                  >
                    <Copy size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Edit / Add Session */}
      <Modal
        isOpen={isSessionModalOpen}
        onClose={() => setIsSessionModalOpen(false)}
        title={editingSession ? 'Edit class session' : 'Add class session'}
      >
        <form onSubmit={handleSaveSession} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Course
            </label>
            {activeCourses.length > 0 ? (
              <select
                value={sessionForm.courseId}
                onChange={(e) => {
                  const cId = e.target.value;
                  const c = courseMap.get(cId);
                  setSessionForm((prev) => ({
                    ...prev,
                    courseId: cId,
                    room: c ? (c.room || prev.room) : prev.room
                  }));
                }}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
              >
                {activeCourses.map((c) => (
                  <option key={c.id} value={c.id} className="text-black dark:text-white bg-white dark:bg-black">
                    {c.name} {c.code ? `(${c.code})` : ''}
                  </option>
                ))}
                <option value="new" className="text-black dark:text-white bg-white dark:bg-black">
                  + Add new course...
                </option>
              </select>
            ) : null}
          </div>

          {(activeCourses.length === 0 || sessionForm.courseId === 'new') && (
            <div className="space-y-3 p-3 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-black/5 dark:bg-white/5">
              <span className="text-xs font-bold text-black dark:text-white">New Course Info</span>
              <div>
                <input
                  type="text"
                  placeholder="Course title (e.g. Chemistry, Linear Algebra)"
                  value={sessionForm.newCourseName || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, newCourseName: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-black text-sm"
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Course code (optional, e.g. CHEM 101)"
                  value={sessionForm.newCourseCode || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, newCourseCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-black text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Day of week
            </label>
            <select
              value={sessionForm.dayOfWeek}
              onChange={(e) => setSessionForm({ ...sessionForm, dayOfWeek: parseInt(e.target.value, 10) })}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
            >
              {DAYS_OF_WEEK.map((d) => (
                <option key={d.id} value={d.id} className="text-black dark:text-white bg-white dark:bg-black">
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Start time
              </label>
              <input
                type="time"
                value={sessionForm.startTime}
                onChange={(e) => setSessionForm({ ...sessionForm, startTime: e.target.value })}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                End time
              </label>
              <input
                type="time"
                value={sessionForm.endTime}
                onChange={(e) => setSessionForm({ ...sessionForm, endTime: e.target.value })}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Room (optional override)
            </label>
            <input
              type="text"
              placeholder="e.g. B-204"
              value={sessionForm.room}
              onChange={(e) => setSessionForm({ ...sessionForm, room: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden focus:border-black dark:focus:border-white"
            />
          </div>

          <div className="pt-3 flex items-center justify-between">
            {editingSession ? (
              <button
                type="button"
                onClick={() => handleDeleteSession(editingSession)}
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
              Save class
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: One-Day Override */}
      <Modal
        isOpen={!!overrideModalSession}
        onClose={() => setOverrideModalSession(null)}
        title="One-day override"
      >
        <form onSubmit={handleSaveOverride} className="space-y-4">
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            Modify or cancel this specific date without changing your weekly timetable.
          </p>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Target date
            </label>
            <input
              type="date"
              value={overrideForm.date}
              onChange={(e) => setOverrideForm({ ...overrideForm, date: e.target.value })}
              required
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Action for this date
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOverrideForm({ ...overrideForm, status: 'cancelled' })}
                className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all ${
                  overrideForm.status === 'cancelled'
                    ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                    : 'border-[#E5E5E5] dark:border-[#262626]'
                }`}
              >
                Cancel this date
              </button>
              <button
                type="button"
                onClick={() => setOverrideForm({ ...overrideForm, status: 'changed' })}
                className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all ${
                  overrideForm.status === 'changed'
                    ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                    : 'border-[#E5E5E5] dark:border-[#262626]'
                }`}
              >
                Change room / time
              </button>
            </div>
          </div>

          {overrideForm.status === 'changed' && (
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                  New room for this date
                </label>
                <input
                  type="text"
                  placeholder="e.g. Auditorium"
                  value={overrideForm.newRoom}
                  onChange={(e) => setOverrideForm({ ...overrideForm, newRoom: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                    New start time
                  </label>
                  <input
                    type="time"
                    value={overrideForm.newStartTime}
                    onChange={(e) => setOverrideForm({ ...overrideForm, newStartTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                    New end time
                  </label>
                  <input
                    type="time"
                    value={overrideForm.newEndTime}
                    onChange={(e) => setOverrideForm({ ...overrideForm, newEndTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={handleRemoveOverride}
              className="text-xs font-bold text-black dark:text-white underline"
            >
              Clear override
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-bold hover:opacity-90"
            >
              Apply override
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manage Courses */}
      <Modal
        isOpen={isCourseModalOpen}
        onClose={() => setIsCourseModalOpen(false)}
        title="Manage courses"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold text-[#6B6B6B] dark:text-[#9A9A9A]">
              Enrolled courses ({activeCourses.length})
            </span>
          </div>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] max-h-48 overflow-y-auto">
            {activeCourses.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <CourseBadge mark={c.mark} code={c.code} size="sm" />
                  <div>
                    <div className="font-bold text-sm text-black dark:text-white">{c.name}</div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                      {c.code} • {c.creditHours} cr • Rm {c.room || 'TBA'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    if (confirm(`Delete ${c.name} and all its classes, tasks, and exams?`)) {
                      actions.deleteCourse(c.id);
                    }
                  }}
                  className="p-1.5 text-[#6B6B6B] hover:text-black dark:hover:text-white"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleSaveCourse} className="pt-3 border-t border-[#E5E5E5] dark:border-[#262626] space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-black dark:text-white">
              Add new course
            </h4>

            <div>
              <input
                type="text"
                placeholder="Course title (e.g. Operating Systems)"
                value={courseForm.name}
                onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Code (e.g. CS 301)"
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
              />
              <input
                type="text"
                placeholder="Teacher (e.g. Dr. Vance)"
                value={courseForm.teacher}
                onChange={(e) => setCourseForm({ ...courseForm, teacher: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Default room (e.g. B-204)"
                value={courseForm.room}
                onChange={(e) => setCourseForm({ ...courseForm, room: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
              />
              <input
                type="number"
                placeholder="Credits (e.g. 3)"
                value={courseForm.creditHours}
                onChange={(e) => setCourseForm({ ...courseForm, creditHours: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Course visual pattern
              </label>
              <div className="grid grid-cols-4 gap-2">
                {['solid', 'striped', 'dotted', 'outlined'].map((pattern) => (
                  <button
                    key={pattern}
                    type="button"
                    onClick={() => setCourseForm({ ...courseForm, mark: pattern })}
                    className={`py-2 px-1 text-xs font-semibold rounded-lg border flex flex-col items-center space-y-1 ${
                      courseForm.mark === pattern
                        ? 'border-black dark:border-white bg-black/5 dark:bg-white/10'
                        : 'border-[#E5E5E5] dark:border-[#262626]'
                    }`}
                  >
                    <CourseBadge mark={pattern} code={courseForm.code || 'CS'} size="sm" />
                    <span className="capitalize text-[10px]">{pattern}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-bold hover:opacity-90"
              >
                Create course
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
