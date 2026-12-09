import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  MapPin,
  User,
  AlertCircle,
  CheckCircle2,
  Calendar,
  ChevronRight,
  Sparkles,
  ArrowRight,
  BookOpen
} from 'lucide-react';
import { campusTracker } from '../lib/geo.js';
import {
  DAYS_OF_WEEK,
  formatDateISO,
  formatHumanDate,
  formatTime24,
  getCountdown,
  parseTimeToMinutes,
  isDueThisWeek,
  isPastDate
} from '../lib/dates.js';
import CourseBadge from '../components/CourseBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function TodayScreen({
  store,
  onNavigateTab,
  onOpenClassDetail,
  onOpenTaskDetail
}) {
  const {
    activeCourses,
    activeSessions,
    overrides,
    activeAssignments,
    attendance,
    courseMap,
    actions
  } = store;

  // Live clock tick every 30 seconds
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Campus proximity live status
  const [campusStatus, setCampusStatus] = useState({ isInside: false, currentDistance: null });
  useEffect(() => {
    return campusTracker.subscribe((st) => setCampusStatus(st));
  }, []);

  const todayISO = useMemo(() => formatDateISO(now), [now]);
  const currentDayOfWeek = useMemo(() => now.getDay(), [now]);
  const currentMinutes = useMemo(() => now.getHours() * 60 + now.getMinutes(), [now]);

  // Today's scheduled sessions with overrides applied
  const todaySessions = useMemo(() => {
    const list = activeSessions
      .filter((s) => s.dayOfWeek === currentDayOfWeek)
      .map((session) => {
        const course = courseMap.get(session.courseId);
        const override = overrides.find(
          (o) => o.sessionId === session.id && o.date === todayISO
        );

        const startTime = override?.newStartTime || session.startTime;
        const endTime = override?.newEndTime || session.endTime;
        const room = override?.newRoom || session.room || course?.room || 'TBA';
        const isCancelled = override?.status === 'cancelled';
        const isUpdated = override?.status === 'changed';

        const att = attendance.find(
          (a) => a.sessionId === session.id && a.date === todayISO
        );

        return {
          ...session,
          course,
          startTime,
          endTime,
          room,
          isCancelled,
          isUpdated,
          startMin: parseTimeToMinutes(startTime),
          endMin: parseTimeToMinutes(endTime),
          attendanceStatus: att?.status || null
        };
      })
      .sort((a, b) => a.startMin - b.startMin);

    return list;
  }, [activeSessions, currentDayOfWeek, courseMap, overrides, todayISO, attendance]);

  // Determine the Next Class (or currently in progress class)
  const heroClassInfo = useMemo(() => {
    // 1. Look for upcoming or ongoing class today
    const activeToday = todaySessions.filter((s) => !s.isCancelled);

    // In-progress class
    const ongoing = activeToday.find(
      (s) => currentMinutes >= s.startMin && currentMinutes < s.endMin
    );
    if (ongoing) {
      const minutesLeft = ongoing.endMin - currentMinutes;
      const progressPercent = Math.min(
        100,
        Math.max(0, ((currentMinutes - ongoing.startMin) / (ongoing.endMin - ongoing.startMin)) * 100)
      );
      return {
        session: ongoing,
        status: 'ongoing',
        badgeText: 'In session',
        countdownText: `${minutesLeft}m left`,
        progressPercent,
        isToday: true
      };
    }

    // Next class today
    const upcomingToday = activeToday.find((s) => s.startMin > currentMinutes);
    if (upcomingToday) {
      const diffMins = upcomingToday.startMin - currentMinutes;
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      const countdownText = hours > 0 ? `in ${hours}h ${mins}m` : `in ${mins}m`;
      return {
        session: upcomingToday,
        status: 'upcoming',
        badgeText: 'Next class',
        countdownText,
        isToday: true
      };
    }

    // 2. If none left today, find next class on next day it occurs
    for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
      const targetDay = (currentDayOfWeek + dayOffset) % 7;
      const daySessions = activeSessions
        .filter((s) => s.dayOfWeek === targetDay)
        .map((s) => ({
          ...s,
          course: courseMap.get(s.courseId),
          startMin: parseTimeToMinutes(s.startTime)
        }))
        .sort((a, b) => a.startMin - b.startMin);

      if (daySessions.length > 0) {
        const nextTargetDate = new Date(now);
        nextTargetDate.setDate(now.getDate() + dayOffset);
        const dayLabel = DAYS_OF_WEEK.find((d) => d.id === targetDay)?.name || 'Upcoming';
        const firstSession = daySessions[0];
        const countdown = getCountdown(formatDateISO(nextTargetDate), firstSession.startTime);

        return {
          session: firstSession,
          status: 'future',
          badgeText: `Next: ${dayLabel}`,
          countdownText: countdown.text ? `in ${countdown.text}` : '',
          isToday: false,
          dayLabel
        };
      }
    }

    return null;
  }, [todaySessions, currentMinutes, activeSessions, courseMap, currentDayOfWeek, now]);

  // Timeline with free gaps (30 minutes or more)
  const timelineItems = useMemo(() => {
    const items = [];
    for (let i = 0; i < todaySessions.length; i++) {
      const current = todaySessions[i];
      items.push({ type: 'class', data: current });

      // Check gap to next valid session
      if (i < todaySessions.length - 1) {
        const next = todaySessions[i + 1];
        const gapMinutes = next.startMin - current.endMin;
        if (gapMinutes >= 30) {
          items.push({
            type: 'gap',
            minutes: gapMinutes,
            untilTime: next.startTime
          });
        }
      }
    }
    return items;
  }, [todaySessions]);

  // Due soon assignments: overdue, today, this week
  const dueSoon = useMemo(() => {
    const overdue = [];
    const dueToday = [];
    const dueThisWeekList = [];

    activeAssignments
      .filter((a) => !a.done && a.dueDate)
      .forEach((a) => {
        const course = courseMap.get(a.courseId);
        const item = { ...a, course };

        if (a.dueDate < todayISO) {
          overdue.push(item);
        } else if (a.dueDate === todayISO) {
          dueToday.push(item);
        } else if (isDueThisWeek(a.dueDate)) {
          dueThisWeekList.push(item);
        }
      });

    return { overdue, dueToday, dueThisWeek: dueThisWeekList };
  }, [activeAssignments, todayISO, courseMap]);

  return (
    <div className="space-y-6 pb-24">
      {/* Top Date Header */}
      <div className="flex items-baseline justify-between pt-1">
        <div>
          <span className="text-xs uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] font-medium">
            {DAYS_OF_WEEK.find((d) => d.id === currentDayOfWeek)?.name || 'Today'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white">
            {now.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}
          </h1>
        </div>
        <div className="text-right">
          <span className="text-sm font-medium text-[#6B6B6B] dark:text-[#9A9A9A]">
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Campus Proximity & Silent Mode Status Banner */}
      {campusStatus.isInside ? (
        <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold">Inside Campus • Silent Mode Engaged</span>
          </div>
          <button
            onClick={() => onNavigateTab('materials')}
            className="text-[11px] font-bold px-2.5 py-1 bg-white dark:bg-black rounded-lg shadow-xs flex items-center space-x-1"
          >
            <BookOpen size={13} />
            <span>Open Slides</span>
          </button>
        </div>
      ) : store.settings?.proximityEnabled && store.settings?.campusLat ? (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs">
          <div className="flex items-center space-x-2 text-[#6B6B6B] dark:text-[#9A9A9A]">
            <MapPin size={14} />
            <span>
              Campus distance:{' '}
              <strong className="text-black dark:text-white">
                {campusStatus.currentDistance !== null ? `${campusStatus.currentDistance}m` : 'monitoring...'}
              </strong>
            </span>
          </div>
          <button
            onClick={() => onNavigateTab('materials')}
            className="text-[11px] font-semibold text-black dark:text-white flex items-center space-x-1"
          >
            <BookOpen size={13} />
            <span>Materials</span>
          </button>
        </div>
      ) : null}

      {/* Hero Element: "Next class" block */}
      {heroClassInfo ? (
        <div
          onClick={() => onOpenClassDetail(heroClassInfo.session)}
          className="rounded-2xl p-6 bg-black text-white dark:bg-white dark:text-black cursor-pointer transition-transform active:scale-[0.99] shadow-md relative overflow-hidden"
        >
          {/* Top meta row */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm bg-white/20 dark:bg-black/10">
                {heroClassInfo.badgeText}
              </span>
              <span className="text-xs opacity-75">
                {heroClassInfo.countdownText}
              </span>
            </div>
            <div className="text-sm font-semibold opacity-90">
              {heroClassInfo.session.startTime} - {heroClassInfo.session.endTime}
            </div>
          </div>

          {/* Main Course Info */}
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight line-clamp-1">
              {heroClassInfo.session.course?.name || 'Class'}
            </h2>
            <p className="text-sm opacity-80 mt-0.5">
              {heroClassInfo.session.course?.code || ''}
            </p>
          </div>

          {/* Room and Teacher */}
          <div className="flex items-end justify-between pt-2 border-t border-white/15 dark:border-black/15">
            <div>
              <div className="text-xs uppercase tracking-wider opacity-60">Room</div>
              <div className="text-xl font-bold tracking-tight">
                {heroClassInfo.session.room}
              </div>
            </div>

            {heroClassInfo.session.course?.teacher && (
              <div className="text-right">
                <div className="text-xs uppercase tracking-wider opacity-60">Teacher</div>
                <div className="text-sm font-medium opacity-90">
                  {heroClassInfo.session.course.teacher}
                </div>
              </div>
            )}
          </div>

          {/* In-Session Progress Bar */}
          {heroClassInfo.status === 'ongoing' && (
            <div className="mt-4 pt-3 border-t border-white/10 dark:border-black/10">
              <div className="w-full bg-white/20 dark:bg-black/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-white dark:bg-black h-full transition-all duration-500"
                  style={{ width: `${heroClassInfo.progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl p-6 border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#141414] text-center">
          <p className="text-sm text-[#6B6B6B] dark:text-[#9A9A9A]">
            No upcoming classes scheduled. Enjoy your free time!
          </p>
        </div>
      )}

      {/* Timeline Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-black dark:text-white">
            Today's Schedule
          </h2>
          <span className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            {todaySessions.length} {todaySessions.length === 1 ? 'class' : 'classes'}
          </span>
        </div>

        {timelineItems.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No classes scheduled for today"
            description={
              activeSessions.length > 0
                ? "You're all clear for today! You have classes scheduled on other days in your timetable."
                : "You don't have any classes in your schedule yet. Add a class in Timetable."
            }
            actionText={activeSessions.length > 0 ? "View Timetable" : "Add a class"}
            onAction={() => onNavigateTab('timetable')}
          />
        ) : (
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
            {timelineItems.map((item, idx) => {
              if (item.type === 'gap') {
                return (
                  <div
                    key={`gap-${idx}`}
                    className="py-2.5 px-3 flex items-center justify-center text-xs text-[#6B6B6B] dark:text-[#9A9A9A] bg-[#FAFAFA] dark:bg-[#111111]"
                  >
                    <span className="h-px bg-[#E5E5E5] dark:bg-[#262626] flex-1 mr-3" />
                    <span>{item.minutes}m free time until {item.untilTime}</span>
                    <span className="h-px bg-[#E5E5E5] dark:bg-[#262626] flex-1 ml-3" />
                  </div>
                );
              }

              const s = item.data;
              return (
                <div
                  key={s.id}
                  onClick={() => onOpenClassDetail(s)}
                  className={`py-3.5 px-1 flex items-start space-x-3 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${
                    s.isCancelled ? 'opacity-50 line-through' : ''
                  }`}
                >
                  {/* Left: Time column */}
                  <div className="w-14 flex-shrink-0 text-left">
                    <div className="text-sm font-bold leading-tight">
                      {s.startTime}
                    </div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] leading-tight">
                      {s.endTime}
                    </div>
                  </div>

                  {/* Vertical bar */}
                  <div className="w-0.5 self-stretch bg-black dark:bg-white rounded-full flex-shrink-0" />

                  {/* Course Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2">
                      <span className="font-semibold text-sm truncate text-black dark:text-white">
                        {s.course?.name || 'Class'}
                      </span>
                      {s.isCancelled && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-xs bg-black text-white dark:bg-white dark:text-black">
                          Cancelled
                        </span>
                      )}
                      {s.isUpdated && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-xs border border-black dark:border-white">
                          Updated
                        </span>
                      )}
                    </div>

                    <div className="flex items-center text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 space-x-3">
                      <span>Room {s.room}</span>
                      {s.course?.teacher && <span>• {s.course.teacher}</span>}
                    </div>
                  </div>

                  {/* Quick Attendance status */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextStatus =
                        s.attendanceStatus === 'present'
                          ? 'absent'
                          : s.attendanceStatus === 'absent'
                          ? 'late'
                          : 'present';
                      actions.recordAttendance(s.id, todayISO, nextStatus);
                    }}
                    className="flex-shrink-0"
                    title="Tap to toggle attendance"
                  >
                    <span
                      className={`text-[11px] font-bold px-2 py-1 rounded-sm border ${
                        s.attendanceStatus === 'present'
                          ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                          : s.attendanceStatus === 'absent'
                          ? 'line-through border-black dark:border-white'
                          : s.attendanceStatus === 'late'
                          ? 'italic border-black dark:border-white'
                          : 'border-[#E5E5E5] dark:border-[#262626] text-[#6B6B6B]'
                      }`}
                    >
                      {s.attendanceStatus ? s.attendanceStatus : 'Mark'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Due Soon Section */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-black dark:text-white">
            Due Soon
          </h2>
          <button
            onClick={() => onNavigateTab('tasks')}
            className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] hover:text-black dark:hover:text-white flex items-center font-medium"
          >
            All tasks <ArrowRight size={14} className="ml-1" />
          </button>
        </div>

        {dueSoon.overdue.length === 0 &&
        dueSoon.dueToday.length === 0 &&
        dueSoon.dueThisWeek.length === 0 ? (
          <div className="p-4 rounded-lg border border-[#E5E5E5] dark:border-[#262626] text-center text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            No pending assignments due this week.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
            {/* Overdue */}
            {dueSoon.overdue.map((item) => (
              <div
                key={item.id}
                onClick={() => onOpenTaskDetail(item)}
                className="py-3 px-1 flex items-start space-x-3 cursor-pointer"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.toggleAssignment(item.id);
                  }}
                  className="mt-0.5 w-5 h-5 rounded-xs border-2 border-black dark:border-white flex items-center justify-center flex-shrink-0"
                >
                  {item.done && <CheckCircle2 size={16} />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-black dark:text-white underline">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2">
                    <span className="font-bold">Overdue ({item.dueDate})</span>
                    <span>• {item.course?.name}</span>
                  </div>
                </div>
              </div>
            ))}

            {/* Today */}
            {dueSoon.dueToday.map((item) => (
              <div
                key={item.id}
                onClick={() => onOpenTaskDetail(item)}
                className="py-3 px-1 flex items-start space-x-3 cursor-pointer"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.toggleAssignment(item.id);
                  }}
                  className="mt-0.5 w-5 h-5 rounded-xs border-2 border-black dark:border-white flex items-center justify-center flex-shrink-0"
                >
                  {item.done && <CheckCircle2 size={16} />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-black dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2">
                    <span className="font-bold">Due today</span>
                    <span>• {item.course?.name}</span>
                  </div>
                </div>
              </div>
            ))}

            {/* This week */}
            {dueSoon.dueThisWeek.map((item) => (
              <div
                key={item.id}
                onClick={() => onOpenTaskDetail(item)}
                className="py-3 px-1 flex items-start space-x-3 cursor-pointer"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.toggleAssignment(item.id);
                  }}
                  className="mt-0.5 w-5 h-5 rounded-xs border border-[#6B6B6B] dark:border-[#9A9A9A] flex items-center justify-center flex-shrink-0"
                >
                  {item.done && <CheckCircle2 size={16} />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-black dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5 flex items-center space-x-2">
                    <span>{formatHumanDate(item.dueDate)}</span>
                    <span>• {item.course?.name}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
