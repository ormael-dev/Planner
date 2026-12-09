import React, { useState, useMemo, useEffect } from 'react';
import {
  UserCheck,
  Timer,
  Award,
  Layers,
  HardDriveDownload,
  Settings as SettingsIcon,
  ChevronRight,
  ArrowLeft,
  MapPin,
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  Share2,
  Upload,
  RefreshCw,
  Bell,
  VolumeX,
  Volume2,
  Headphones,
  Plus,
  Trash2,
  Archive,
  Check
} from 'lucide-react';
import {
  formatDateISO,
  formatHumanDate,
  calculateHaversineDistance
} from '../lib/dates.js';
import {
  parseGoogleMapsLink,
  getCurrentDeviceLocation,
  checkProximity,
  campusTracker,
  formatCampusVoiceBriefing
} from '../lib/geo.js';
import { silentModeService } from '../lib/silentMode.js';
import { scheduler } from '../lib/notifications.js';
import CourseBadge from '../components/CourseBadge.jsx';
import Modal from '../components/Modal.jsx';

export default function MoreScreen({
  store,
  onShowSnackbar
}) {
  const {
    snapshot,
    activeSemester,
    activeCourses,
    activeSessions,
    attendance,
    studyLogs,
    settings,
    courseMap,
    actions
  } = store;

  // Navigation within "More" tab
  // 'index' | 'attendance' | 'study' | 'grades' | 'campus' | 'semesters' | 'backup' | 'settings'
  const [subView, setSubView] = useState('index');

  // ================= 1. ATTENDANCE SUBVIEW =================
  const courseAttendanceStats = useMemo(() => {
    return activeCourses.map((course) => {
      const courseSessionIds = new Set(
        activeSessions.filter((s) => s.courseId === course.id).map((s) => s.id)
      );

      const records = attendance.filter((a) => courseSessionIds.has(a.sessionId));
      const total = records.length;
      const presentCount = records.filter((a) => a.status === 'present').length;
      const lateCount = records.filter((a) => a.status === 'late').length;
      const absentCount = records.filter((a) => a.status === 'absent').length;

      // Late counts as 0.5 or 1 depending on rule; standard 1 present
      const effectivePresent = presentCount + lateCount * 0.5;
      const percent = total > 0 ? Math.round((effectivePresent / total) * 100) : 100;
      const isBelowLimit = total > 0 && percent < (settings?.attendanceLimit || 75);

      return {
        course,
        total,
        presentCount,
        lateCount,
        absentCount,
        percent,
        isBelowLimit
      };
    });
  }, [activeCourses, activeSessions, attendance, settings]);

  // ================= 2. STUDY TIMER (POMODORO) =================
  const [studyCourseId, setStudyCourseId] = useState(() => activeCourses[0]?.id || '');
  const [studyMinutesTarget, setStudyMinutesTarget] = useState(25);
  const [breakMinutesTarget, setBreakMinutesTarget] = useState(5);
  const [isBreak, setIsBreak] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [endTimeTimestamp, setEndTimeTimestamp] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(25 * 60);

  useEffect(() => {
    let interval = null;
    if (timerRunning && endTimeTimestamp) {
      interval = setInterval(() => {
        const remainingMs = endTimeTimestamp - Date.now();
        const remSecs = Math.max(0, Math.ceil(remainingMs / 1000));
        setSecondsRemaining(remSecs);

        if (remSecs <= 0) {
          clearInterval(interval);
          setTimerRunning(false);

          // Save completed focus minutes
          if (!isBreak && studyCourseId) {
            actions.addStudyLog(studyCourseId, formatDateISO(), studyMinutesTarget);
            onShowSnackbar(`Completed ${studyMinutesTarget}m focus session!`);
          }
          const cName = courseMap.get(studyCourseId)?.name;
          scheduler.sendStudyNotification(isBreak, cName);

          // Switch mode
          setIsBreak(!isBreak);
          const nextSecs = (!isBreak ? breakMinutesTarget : studyMinutesTarget) * 60;
          setSecondsRemaining(nextSecs);
          setEndTimeTimestamp(null);
        }
      }, 500);
    }
    return () => clearInterval(interval);
  }, [timerRunning, endTimeTimestamp, isBreak, studyCourseId, studyMinutesTarget, breakMinutesTarget, actions, courseMap, onShowSnackbar]);

  const handleStartTimer = () => {
    const end = Date.now() + secondsRemaining * 1000;
    setEndTimeTimestamp(end);
    setTimerRunning(true);
  };

  const handlePauseTimer = () => {
    setTimerRunning(false);
    setEndTimeTimestamp(null);
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setEndTimeTimestamp(null);
    setSecondsRemaining((isBreak ? breakMinutesTarget : studyMinutesTarget) * 60);
  };

  // Weekly study minutes per course
  const weeklyStudyStats = useMemo(() => {
    const today = new Date();
    const map = new Map();
    activeCourses.forEach((c) => map.set(c.id, { course: c, totalMinutes: 0 }));

    studyLogs.forEach((log) => {
      if (map.has(log.courseId)) {
        map.get(log.courseId).totalMinutes += log.minutes || 0;
      }
    });

    return Array.from(map.values());
  }, [activeCourses, studyLogs]);

  // ================= 3. GRADES & GPA =================
  const gradeScalePoints = {
    'A+': 4.0,
    A: 4.0,
    'A-': 3.7,
    'B+': 3.3,
    B: 3.0,
    'B-': 2.7,
    'C+': 2.3,
    C: 2.0,
    'C-': 1.7,
    'D+': 1.3,
    D: 1.0,
    F: 0.0
  };

  const currentSemesterGPA = useMemo(() => {
    let totalCredits = 0;
    let totalQualityPoints = 0;

    activeCourses.forEach((c) => {
      const credits = Number(c.creditHours) || 0;
      if (c.grade && gradeScalePoints[c.grade] !== undefined) {
        totalCredits += credits;
        totalQualityPoints += credits * gradeScalePoints[c.grade];
      }
    });

    if (totalCredits === 0) return 'N/A';
    return (totalQualityPoints / totalCredits).toFixed(2);
  }, [activeCourses]);

  const cumulativeGPA = useMemo(() => {
    let totalCredits = 0;
    let totalQualityPoints = 0;

    snapshot.courses.forEach((c) => {
      const credits = Number(c.creditHours) || 0;
      if (c.grade && gradeScalePoints[c.grade] !== undefined) {
        totalCredits += credits;
        totalQualityPoints += credits * gradeScalePoints[c.grade];
      }
    });

    if (totalCredits === 0) return 'N/A';
    return (totalQualityPoints / totalCredits).toFixed(2);
  }, [snapshot.courses]);

  // Target GPA Estimator
  const [targetGPA, setTargetGPA] = useState(3.8);
  const targetRequiredGPA = useMemo(() => {
    // Ungraded courses in current semester
    const ungraded = activeCourses.filter((c) => !c.grade);
    const graded = activeCourses.filter((c) => c.grade && gradeScalePoints[c.grade] !== undefined);

    const gradedCredits = graded.reduce((sum, c) => sum + (Number(c.creditHours) || 0), 0);
    const gradedPoints = graded.reduce((sum, c) => sum + (Number(c.creditHours) || 0) * gradeScalePoints[c.grade], 0);

    const remainingCredits = ungraded.reduce((sum, c) => sum + (Number(c.creditHours) || 0), 0);
    if (remainingCredits === 0) return null;

    const neededTotalPoints = targetGPA * (gradedCredits + remainingCredits);
    const neededRemainingPoints = neededTotalPoints - gradedPoints;
    const requiredGPA = neededRemainingPoints / remainingCredits;

    return requiredGPA.toFixed(2);
  }, [activeCourses, targetGPA]);

  // Live Campus Proximity & Silent Mode Status
  const [trackerStatus, setTrackerStatus] = useState({
    isInside: false,
    currentDistance: null
  });
  const [isSilentActive, setIsSilentActive] = useState(false);
  const [dndAccessGranted, setDndAccessGranted] = useState(true);
  const [isBgServiceActive, setIsBgServiceActive] = useState(false);
  const [bgLocGranted, setBgLocGranted] = useState(true);

  useEffect(() => {
    const unsub = campusTracker.subscribe((st) => setTrackerStatus(st));
    silentModeService.isSilentModeActive().then((res) => setIsSilentActive(!!res));
    silentModeService.checkDndPermission().then((res) => setDndAccessGranted(!!res));
    silentModeService.isBackgroundServiceRunning().then((res) => setIsBgServiceActive(!!res));
    silentModeService.checkBackgroundLocationPermission().then((res) => setBgLocGranted(!!res?.allGranted));
    return unsub;
  }, []);

  const [customDistanceInput, setCustomDistanceInput] = useState(() =>
    String(settings?.alertDistance || 150)
  );

  useEffect(() => {
    if (settings?.alertDistance) {
      setCustomDistanceInput(String(settings.alertDistance));
    }
  }, [settings?.alertDistance]);

  const handleToggleBgService = async () => {
    if (isBgServiceActive) {
      await silentModeService.stopBackgroundLocationService();
      setIsBgServiceActive(false);
      onShowSnackbar('Stopped continuous background location service');
    } else {
      await silentModeService.startBackgroundLocationService({
        campusLat: settings?.campusLat,
        campusLng: settings?.campusLng,
        alertDistance: settings?.alertDistance || 150,
        silentReminderEnabled: settings?.silentReminderEnabled !== false,
        campusVoiceEnabled: settings?.campusVoiceEnabled !== false,
        mutePhoneOnlyWithHeadset: settings?.mutePhoneOnlyWithHeadset !== false
      });
      setIsBgServiceActive(true);
      onShowSnackbar('Continuous background location service is active in status bar');
    }
  };

  const handleExemptBattery = async () => {
    await silentModeService.requestIgnoreBatteryOptimizations();
    onShowSnackbar('Requested battery optimization exemption');
  };

  const handleToggleSilentMode = async () => {
    const next = !isSilentActive;
    await silentModeService.setSilentMode(next, 'silent', {
      mutePhoneOnlyWithHeadset: settings?.mutePhoneOnlyWithHeadset !== false
    });
    setIsSilentActive(next);
    onShowSnackbar(
      next
        ? settings?.mutePhoneOnlyWithHeadset !== false
          ? 'Phone speaker silenced (earphones stay unmuted)'
          : 'Phone & media set to Silent mode'
        : 'Phone restored to Normal sound mode'
    );
  };

  const handleGrantDnd = async () => {
    await silentModeService.requestDndPermission();
    onShowSnackbar('Opening Do Not Disturb access settings...');
  };

  const handleCheckLocationNow = async () => {
    try {
      await campusTracker.checkLocation();
      onShowSnackbar('Checked device proximity against campus coordinates');
    } catch (e) {
      alert('Location check failed: ' + e.message);
    }
  };

  const handlePlaySoundTest = () => {
    silentModeService.playAlertChime();
    onShowSnackbar('Played notification alert sound');
  };

  // ================= 4. CAMPUS PROXIMITY ALERT =================
  const [campusLinkInput, setCampusLinkInput] = useState(settings?.campusLink || '');
  const [campusLatInput, setCampusLatInput] = useState(settings?.campusLat || '');
  const [campusLngInput, setCampusLngInput] = useState(settings?.campusLng || '');
  const [parsingError, setParsingError] = useState('');

  const handleParseLink = () => {
    setParsingError('');
    const res = parseGoogleMapsLink(campusLinkInput);
    if (res?.success) {
      setCampusLatInput(res.lat);
      setCampusLngInput(res.lng);
      actions.updateSettings({
        campusLat: res.lat,
        campusLng: res.lng,
        campusLink: campusLinkInput
      });
      onShowSnackbar(`Coordinates parsed: ${res.lat}, ${res.lng}`);
    } else {
      setParsingError(res?.error || 'Invalid link.');
    }
  };

  const handleUseCurrentLocation = async () => {
    try {
      const pos = await getCurrentDeviceLocation();
      setCampusLatInput(pos.lat);
      setCampusLngInput(pos.lng);
      actions.updateSettings({
        campusLat: pos.lat,
        campusLng: pos.lng
      });
      onShowSnackbar(`Campus set to: ${pos.lat}, ${pos.lng}`);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleTestVoiceBriefing = async () => {
    const todaySessions = activeSessions
      .filter((s) => s.dayOfWeek === new Date().getDay())
      .map((s) => {
        const c = courseMap.get(s.courseId);
        return {
          courseName: c?.name || 'Class',
          startTime: s.startTime,
          room: s.room || c?.room || 'TBA',
          type: s.type || ''
        };
      });
    const todayISO = new Date().toISOString().slice(0, 10);
    const tasksDueToday = (store.activeAssignments || []).filter(
      (a) => !a.completed && a.dueDate === todayISO
    ).length;
    const briefing = formatCampusVoiceBriefing(todaySessions, { tasksDueToday });
    await silentModeService.speakText(briefing);
    onShowSnackbar('🔊 Speaking campus arrival briefing...');
  };

  const handleTestCampusNotification = async () => {
    const todaySessions = activeSessions
      .filter((s) => s.dayOfWeek === new Date().getDay())
      .map((s) => {
        const c = courseMap.get(s.courseId);
        return {
          courseName: c?.name || 'Class',
          startTime: s.startTime,
          room: s.room || c?.room || 'TBA'
        };
      })
      .slice(0, 3);

    await scheduler.sendCampusAlert(todaySessions);
    onShowSnackbar('Test proximity notification dispatched');
  };

  // ================= 5. BACKUP & RESTORE =================
  const handleExportBackup = async () => {
    const backup = await actions.exportBackup();
    const jsonStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planner-backup-${formatDateISO()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onShowSnackbar('Backup JSON exported');
  };

  const handleImportBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target.result;
        const result = await actions.validateAndImportBackup(text);
        if (confirm(`Restore backup with ${result.summary.coursesCount} courses and ${result.summary.sessionsCount} sessions? This will replace your current schedule.`)) {
          await result.apply();
          onShowSnackbar('Backup restored successfully');
          setSubView('index');
        }
      } catch (err) {
        alert(err.message || 'Failed to restore backup');
      }
    };
    reader.readAsText(file);
  };

  // ================= 6. SEMESTER MANAGEMENT =================
  const [newSemName, setNewSemName] = useState('');
  const handleAddSemester = async (e) => {
    e.preventDefault();
    if (!newSemName.trim()) return;
    await actions.saveSemester({
      name: newSemName,
      startDate: formatDateISO(),
      endDate: '',
      isActive: false,
      isArchived: false
    });
    setNewSemName('');
    onShowSnackbar('New semester created');
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center space-x-2">
          {subView !== 'index' && (
            <button
              onClick={() => setSubView('index')}
              className="p-1 -ml-1 text-black dark:text-white rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-black dark:text-white capitalize">
            {subView === 'index' ? 'More' : subView}
          </h1>
        </div>
      </div>

      {/* SUBVIEW: INDEX */}
      {subView === 'index' && (
        <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
          {[
            { id: 'attendance', label: 'Attendance', desc: 'Track class presence & limits', icon: UserCheck },
            { id: 'study', label: 'Study timer', desc: 'Pomodoro focus timer & logs', icon: Timer },
            { id: 'grades', label: 'Grades & GPA', desc: 'GPA calculator & target estimator', icon: Award },
            { id: 'campus', label: 'Campus proximity alert', desc: 'Background location reminder', icon: MapPin },
            { id: 'semesters', label: 'Semesters', desc: 'Active & archived terms', icon: Layers },
            { id: 'backup', label: 'Backup & restore', desc: 'JSON export & import', icon: HardDriveDownload },
            { id: 'settings', label: 'Settings', desc: 'Themes, notifications, about', icon: SettingsIcon }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={() => setSubView(item.id)}
                className="py-4 px-1 flex items-center justify-between cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-lg border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center text-black dark:text-white flex-shrink-0">
                    <Icon size={20} strokeWidth={1.8} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-black dark:text-white">
                      {item.label}
                    </h3>
                    <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-[#6B6B6B] dark:text-[#9A9A9A]" />
              </div>
            );
          })}
        </div>
      )}

      {/* SUBVIEW: ATTENDANCE */}
      {subView === 'attendance' && (
        <div className="space-y-4">
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            Requirement limit: <span className="font-bold">{settings?.attendanceLimit || 75}%</span>. Warnings are shown when below threshold.
          </p>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <div className="pr-3">
              <div className="text-xs font-bold text-black dark:text-white flex items-center space-x-1.5">
                <MapPin size={14} />
                <span>Auto-mark Present on campus</span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                Automatically marks scheduled classes Present when you are inside campus proximity
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings?.autoAttendanceEnabled !== false}
              onChange={(e) => actions.updateSettings({ autoAttendanceEnabled: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
            {courseAttendanceStats.map((item) => (
              <div key={item.course.id} className="py-3 px-1 flex items-start justify-between">
                <div className="flex items-start space-x-3">
                  <CourseBadge mark={item.course.mark} code={item.course.code} size="md" />
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-black dark:text-white">
                        {item.course.name}
                      </span>
                      {item.isBelowLimit && (
                        <div className="flex items-center space-x-1 text-black dark:text-white border border-black dark:border-white px-1.5 py-0.5 rounded-xs font-bold text-[10px]">
                          <AlertTriangle size={12} />
                          <span>Warning</span>
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] mt-0.5">
                      {item.presentCount} present • {item.lateCount} late • {item.absentCount} absent
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div
                    className={`text-lg tracking-tight ${
                      item.isBelowLimit ? 'font-bold underline' : 'font-semibold'
                    }`}
                  >
                    {item.total > 0 ? `${item.percent}%` : '100%'}
                  </div>
                  <div className="text-[10px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                    {item.total} recorded
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW: STUDY TIMER (POMODORO) */}
      {subView === 'study' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-black dark:border-white p-6 text-center bg-black/5 dark:bg-white/5">
            <span className="text-xs uppercase font-bold tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A]">
              {isBreak ? 'Break Session' : 'Focus Session'}
            </span>

            {/* Countdown display */}
            <div className="text-5xl font-mono font-bold my-4 text-black dark:text-white">
              {String(Math.floor(secondsRemaining / 60)).padStart(2, '0')}:
              {String(secondsRemaining % 60).padStart(2, '0')}
            </div>

            {/* Course Selector */}
            {!isBreak && (
              <div className="max-w-xs mx-auto mb-4">
                <select
                  value={studyCourseId}
                  onChange={(e) => setStudyCourseId(e.target.value)}
                  className="w-full text-xs font-medium px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-white dark:bg-black text-black dark:text-white text-center"
                >
                  {activeCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code || ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Timer Controls */}
            <div className="flex items-center justify-center space-x-3">
              <button
                onClick={timerRunning ? handlePauseTimer : handleStartTimer}
                className="px-6 py-2.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-bold flex items-center space-x-2"
              >
                {timerRunning ? <Pause size={16} /> : <Play size={16} />}
                <span>{timerRunning ? 'Pause' : 'Start'}</span>
              </button>

              <button
                onClick={handleResetTimer}
                className="p-2.5 border border-black dark:border-white rounded-lg text-black dark:text-white"
                title="Reset timer"
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>

          {/* Weekly study bar chart in black and grey */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-black dark:text-white">
              Weekly study minutes
            </h3>

            <div className="space-y-2">
              {weeklyStudyStats.map((item) => {
                const max = Math.max(...weeklyStudyStats.map((s) => s.totalMinutes), 60);
                const pct = Math.min(100, Math.round((item.totalMinutes / max) * 100));
                return (
                  <div key={item.course.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold truncate">{item.course.name}</span>
                      <span className="text-[#6B6B6B] dark:text-[#9A9A9A] font-mono">
                        {item.totalMinutes}m
                      </span>
                    </div>
                    <div className="w-full bg-[#E5E5E5] dark:bg-[#262626] h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-black dark:bg-white h-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW: GRADES & GPA */}
      {subView === 'grades' && (
        <div className="space-y-5">
          {/* GPA Scorecards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#141414] text-center">
              <span className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] uppercase tracking-wider">
                Semester GPA
              </span>
              <div className="text-3xl font-bold mt-1 text-black dark:text-white">
                {currentSemesterGPA}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#141414] text-center">
              <span className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A] uppercase tracking-wider">
                Cumulative GPA
              </span>
              <div className="text-3xl font-bold mt-1 text-black dark:text-white">
                {cumulativeGPA}
              </div>
            </div>
          </div>

          {/* Target GPA Estimator */}
          <div className="p-4 rounded-xl border border-black dark:border-white space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-black dark:text-white">
              Target GPA Estimator
            </h4>
            <div className="flex items-center space-x-3">
              <input
                type="number"
                step="0.05"
                min="0"
                max="4.0"
                value={targetGPA}
                onChange={(e) => setTargetGPA(parseFloat(e.target.value) || 0)}
                className="w-24 px-3 py-1.5 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm font-bold"
              />
              <span className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                Target semester GPA
              </span>
            </div>

            {targetRequiredGPA !== null ? (
              <p className="text-xs text-black dark:text-white">
                You need an average grade point of{' '}
                <span className="font-bold underline text-sm">{targetRequiredGPA}</span> in your
                remaining ungraded courses to achieve a {targetGPA} GPA.
              </p>
            ) : (
              <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                All courses in this semester already have final grades assigned.
              </p>
            )}
          </div>

          {/* Course Grades list */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A]">
              Course Grades
            </h4>
            <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
              {activeCourses.map((c) => (
                <div key={c.id} className="py-2.5 px-1 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-black dark:text-white">{c.name}</div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">{c.creditHours} credits</div>
                  </div>
                  <select
                    value={c.grade || ''}
                    onChange={(e) => actions.saveCourse({ ...c, grade: e.target.value })}
                    className="px-2 py-1 border border-[#E5E5E5] dark:border-[#262626] rounded-md text-xs font-bold bg-transparent text-black dark:text-white"
                  >
                    <option value="" className="text-black dark:text-white bg-white dark:bg-black">None</option>
                    {['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'].map((g) => (
                      <option key={g} value={g} className="text-black dark:text-white bg-white dark:bg-black">
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW: CAMPUS PROXIMITY */}
      {subView === 'campus' && (
        <div className="space-y-4">
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            When you enter your campus radius, Planner detects your arrival, sends a schedule alert with sound, and automatically engages phone silent mode during your campus stay.
          </p>

          {/* Live Proximity & Geofence Status Card */}
          <div className="p-4 border border-[#E5E5E5] dark:border-[#262626] rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A]">
                Live Proximity Status
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                  trackerStatus.isInside
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-black/5 dark:bg-white/10 text-[#6B6B6B] dark:text-[#9A9A9A]'
                }`}
              >
                {trackerStatus.isInside ? '📍 Inside Campus (Silent Mode)' : 'Outside Campus Radius'}
              </span>
            </div>

            <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
              Current distance to campus:{' '}
              <strong className="text-black dark:text-white">
                {trackerStatus.currentDistance !== null ? `${trackerStatus.currentDistance} meters` : 'Acquiring GPS...'}
              </strong>
            </div>

            <div className="flex space-x-2 pt-1">
              <button
                type="button"
                onClick={handleCheckLocationNow}
                className="flex-1 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5"
              >
                Check Location Now
              </button>
              <button
                type="button"
                onClick={handlePlaySoundTest}
                className="flex-1 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5"
              >
                Test Sound Chime
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <span className="text-sm font-bold text-black dark:text-white">
              Enable campus proximity alert
            </span>
            <input
              type="checkbox"
              checked={settings?.proximityEnabled || false}
              onChange={(e) => actions.updateSettings({ proximityEnabled: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Google Maps campus link
            </label>
            <div className="flex space-x-2">
              <input
                type="text"
                placeholder="Paste link with coordinates..."
                value={campusLinkInput}
                onChange={(e) => setCampusLinkInput(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleParseLink}
                className="px-3 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
              >
                Parse
              </button>
            </div>
            {parsingError && (
              <p className="text-xs font-medium mt-1 text-black dark:text-white underline">
                {parsingError}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="w-full py-2.5 border border-black dark:border-white rounded-lg text-xs font-bold text-black dark:text-white flex items-center justify-center space-x-2"
          >
            <MapPin size={16} />
            <span>Use my current location</span>
          </button>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <div className="pr-3">
              <div className="text-xs font-bold text-black dark:text-white flex items-center space-x-1.5">
                <UserCheck size={14} />
                <span>Auto-mark attendance on campus</span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                Marks scheduled classes Present automatically when inside campus radius
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings?.autoAttendanceEnabled !== false}
              onChange={(e) => actions.updateSettings({ autoAttendanceEnabled: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Latitude
              </label>
              <input
                type="number"
                step="any"
                value={campusLatInput}
                onChange={(e) => {
                  setCampusLatInput(e.target.value);
                  actions.updateSettings({ campusLat: parseFloat(e.target.value) || 0 });
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
                Longitude
              </label>
              <input
                type="number"
                step="any"
                value={campusLngInput}
                onChange={(e) => {
                  setCampusLngInput(e.target.value);
                  actions.updateSettings({ campusLng: parseFloat(e.target.value) || 0 });
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A]">
                Alert distance (meters)
              </label>
              <span className="text-xs font-bold text-black dark:text-white">
                {settings?.alertDistance || 150} m
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {[50, 100, 150, 300, 500].map((dist) => (
                <button
                  key={dist}
                  type="button"
                  onClick={() => {
                    setCustomDistanceInput(String(dist));
                    actions.updateSettings({ alertDistance: dist });
                  }}
                  className={`py-2 text-xs font-bold rounded-lg border ${
                    (settings?.alertDistance || 150) === dist
                      ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                      : 'border-[#E5E5E5] dark:border-[#262626]'
                  }`}
                >
                  {dist} m
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="number"
                min={10}
                max={10000}
                step={10}
                placeholder="Custom meters (e.g. 120)"
                value={customDistanceInput}
                onChange={(e) => {
                  setCustomDistanceInput(e.target.value);
                  const val = parseInt(e.target.value, 10);
                  if (Number.isFinite(val) && val >= 10 && val <= 10000) {
                    actions.updateSettings({ alertDistance: val });
                  }
                }}
                className="flex-1 px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(10, Math.min(10000, parseInt(customDistanceInput, 10) || 150));
                  setCustomDistanceInput(String(val));
                  actions.updateSettings({ alertDistance: val });
                  onShowSnackbar(`Campus proximity radius set to ${val} meters`);
                }}
                className="px-3 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
              >
                Set m
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <div className="pr-3">
              <div className="text-xs font-bold text-black dark:text-white flex items-center space-x-1.5">
                <Volume2 size={14} />
                <span>Voice briefing on campus arrival</span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                Reads out your room numbers, class times, and due tasks when arriving
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings?.campusVoiceEnabled !== false}
              onChange={(e) => actions.updateSettings({ campusVoiceEnabled: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <div className="pr-3">
              <div className="text-xs font-bold text-black dark:text-white flex items-center space-x-1.5">
                <Headphones size={14} />
                <span>Mute phone only with AirPods / earphones</span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                Silences phone ringer &amp; speaker while keeping your earphones unmuted
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings?.mutePhoneOnlyWithHeadset !== false}
              onChange={(e) => actions.updateSettings({ mutePhoneOnlyWithHeadset: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div className="flex items-center justify-between p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg">
            <div className="pr-3">
              <div className="text-xs font-bold text-black dark:text-white flex items-center space-x-1.5">
                <UserCheck size={14} />
                <span>Auto-mark attendance on campus</span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                Marks scheduled classes Present automatically when inside campus radius
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings?.autoAttendanceEnabled !== false}
              onChange={(e) => actions.updateSettings({ autoAttendanceEnabled: e.target.checked })}
              className="w-5 h-5 accent-black dark:accent-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTestCampusNotification}
              className="py-2.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold hover:opacity-90"
            >
              Test Notification
            </button>
            <button
              type="button"
              onClick={handleTestVoiceBriefing}
              className="py-2.5 border border-black dark:border-white text-black dark:text-white rounded-lg text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center space-x-1.5"
            >
              <Volume2 size={14} />
              <span>Test Voice Briefing</span>
            </button>
          </div>

          {/* Continuous Background Service & Battery Optimization Controls */}
          <div className="p-4 border border-[#E5E5E5] dark:border-[#262626] rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-black dark:text-white block">
                  Continuous Background Service
                </span>
                <span className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                  Keeps GPS running so proximity triggers when nearing college
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleBgService}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  isBgServiceActive
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[#E5E5E5] dark:border-[#262626] text-black dark:text-white'
                }`}
              >
                {isBgServiceActive ? 'Running' : 'Start Service'}
              </button>
            </div>

            <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between">
              <div className="pr-3">
                <span className="text-xs font-bold text-black dark:text-white block">
                  Background Location Permission
                </span>
                <span className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                  {bgLocGranted
                    ? 'Granted: Location works when app is closed'
                    : 'Set Location to "Allow all the time" for background triggers'}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await silentModeService.requestBackgroundLocationPermission();
                  const status = await silentModeService.checkBackgroundLocationPermission();
                  setBgLocGranted(!!status?.allGranted);
                  if (res?.requested === 'settings') {
                    onShowSnackbar('Open Permissions → Location → Allow all the time');
                  } else if (status?.allGranted) {
                    onShowSnackbar('Background location permission is granted');
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  bgLocGranted
                    ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                    : 'bg-black text-white dark:bg-white dark:text-black'
                }`}
              >
                {bgLocGranted ? 'Granted' : 'Allow All Time'}
              </button>
            </div>

            <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-black dark:text-white block">
                  Battery Optimization Exemption
                </span>
                <span className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                  Prevents Android from shutting down the app in background
                </span>
              </div>
              <button
                type="button"
                onClick={handleExemptBattery}
                className="px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
              >
                Exempt
              </button>
            </div>
          </div>

          {/* Battery Optimization Note */}
          <div className="p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg text-xs space-y-1 bg-[#FAFAFA] dark:bg-[#121212]">
            <span className="font-bold text-black dark:text-white">Device specific tips:</span>
            <p className="text-[#6B6B6B] dark:text-[#9A9A9A]">
              On Xiaomi, Tecno, Infinix, and Samsung devices, also enable "Autostart" and set Battery to "No restrictions" in Android Settings &gt; Apps &gt; Planner.
            </p>
          </div>
        </div>
      )}

      {/* SUBVIEW: SEMESTERS */}
      {subView === 'semesters' && (
        <div className="space-y-4">
          <form onSubmit={handleAddSemester} className="flex space-x-2">
            <input
              type="text"
              placeholder="Semester name (e.g. Spring 2027)"
              value={newSemName}
              onChange={(e) => setNewSemName(e.target.value)}
              required
              className="flex-1 px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black rounded-lg text-xs font-bold"
            >
              Add
            </button>
          </form>

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626] border-y border-[#E5E5E5] dark:border-[#262626]">
            {snapshot.semesters.map((s) => (
              <div key={s.id} className="py-3 px-1 flex items-center justify-between">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-sm text-black dark:text-white">
                      {s.name}
                    </span>
                    {s.isActive && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-xs bg-black text-white dark:bg-white dark:text-black">
                        Active
                      </span>
                    )}
                    {s.isArchived && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-xs border border-black dark:border-white">
                        Archived
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
                    {snapshot.courses.filter((c) => c.semesterId === s.id).length} courses
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {!s.isActive && !s.isArchived && (
                    <button
                      onClick={() => actions.setActiveSemester(s.id)}
                      className="text-xs font-bold px-2.5 py-1 border border-black dark:border-white rounded-md"
                    >
                      Set active
                    </button>
                  )}
                  <button
                    onClick={() => actions.archiveSemester(s.id, !s.isArchived)}
                    className="p-1.5 text-[#6B6B6B] hover:text-black dark:hover:text-white"
                    title={s.isArchived ? 'Unarchive' : 'Archive'}
                  >
                    <Archive size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBVIEW: BACKUP */}
      {subView === 'backup' && (
        <div className="space-y-4">
          <p className="text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            Export all your classes, assignments, exams, and settings to a JSON file, or restore an existing backup.
          </p>

          <button
            onClick={handleExportBackup}
            className="w-full py-3 bg-black text-white dark:bg-white dark:text-black rounded-lg text-sm font-bold flex items-center justify-center space-x-2"
          >
            <Share2 size={16} />
            <span>Export backup (JSON)</span>
          </button>

          <label className="w-full py-3 border border-black dark:border-white rounded-lg text-sm font-bold flex items-center justify-center space-x-2 cursor-pointer text-black dark:text-white">
            <Upload size={16} />
            <span>Restore from JSON file</span>
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* SUBVIEW: SETTINGS */}
      {subView === 'settings' && (
        <div className="space-y-4">
          {/* Theme selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Theme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['auto', 'light', 'dark'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => actions.updateSettings({ theme: t })}
                  className={`py-2 text-xs font-bold rounded-lg border capitalize ${
                    settings?.theme === t
                      ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                      : 'border-[#E5E5E5] dark:border-[#262626]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Reminder Lead Minutes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Class reminder lead time
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[5, 10, 15, 30].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => actions.updateSettings({ reminderLeadMinutes: m })}
                  className={`py-2 text-xs font-bold rounded-lg border ${
                    settings?.reminderLeadMinutes === m
                      ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
                      : 'border-[#E5E5E5] dark:border-[#262626]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          {/* Attendance limit */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6B6B6B] dark:text-[#9A9A9A] mb-1">
              Attendance minimum requirement (%)
            </label>
            <input
              type="number"
              min="50"
              max="100"
              value={settings?.attendanceLimit || 75}
              onChange={(e) => actions.updateSettings({ attendanceLimit: parseInt(e.target.value, 10) || 75 })}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] dark:border-[#262626] bg-transparent text-sm"
            />
          </div>

          {/* Notification Permission Check */}
          <div className="p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-black dark:text-white">Notification permission</div>
              <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">Required for class and task alarms</div>
            </div>
            <button
              onClick={async () => {
                const granted = await scheduler.requestPermissions();
                onShowSnackbar(granted ? 'Permission granted' : 'Permission denied');
              }}
              className="px-3 py-1.5 border border-black dark:border-white text-xs font-bold rounded-md"
            >
              Check / Grant
            </button>
          </div>

          {/* Silent Mode & Ringer Controls */}
          <div className="p-3 border border-[#E5E5E5] dark:border-[#262626] rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-black dark:text-white">Auto campus &amp; class silent mode</div>
                <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                  Silences phone ringer automatically when entering campus or during scheduled classes
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings?.silentReminderEnabled || false}
                onChange={(e) => actions.updateSettings({ silentReminderEnabled: e.target.checked })}
                className="w-5 h-5 accent-black dark:accent-white"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E5E5E5] dark:border-[#262626]">
              <div className="pr-3">
                <div className="text-xs font-bold text-black dark:text-white">Keep AirPods / earphones unmuted</div>
                <div className="text-[11px] text-[#6B6B6B] dark:text-[#9A9A9A]">
                  Mutes phone speaker &amp; ringer only when earphones are connected
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings?.mutePhoneOnlyWithHeadset !== false}
                onChange={(e) => actions.updateSettings({ mutePhoneOnlyWithHeadset: e.target.checked })}
                className="w-5 h-5 accent-black dark:accent-white"
              />
            </div>

            <div className="flex space-x-2 pt-1 border-t border-[#E5E5E5] dark:border-[#262626]">
              <button
                type="button"
                onClick={handleToggleSilentMode}
                className="flex-1 py-1.5 px-2 rounded-md border border-black dark:border-white text-xs font-bold"
              >
                {isSilentActive ? '🔊 Unmute Phone' : '🔕 Mute Phone Now'}
              </button>

              <button
                type="button"
                onClick={handleGrantDnd}
                className="flex-1 py-1.5 px-2 rounded-md border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold text-[#6B6B6B] dark:text-[#9A9A9A]"
              >
                Grant DND Policy
              </button>
            </div>
          </div>

          {/* Demo Data & Reset */}
          <div className="pt-2 space-y-2">
            <button
              onClick={async () => {
                if (confirm('Load sample college schedule demo data?')) {
                  await actions.loadDemoData();
                  onShowSnackbar('Demo college schedule loaded');
                  setSubView('index');
                }
              }}
              className="w-full py-2.5 border border-black dark:border-white rounded-lg text-xs font-bold text-black dark:text-white"
            >
              Load demo data
            </button>

            <button
              onClick={async () => {
                if (confirm('Are you sure you want to clear all data? This cannot be undone.')) {
                  await actions.clearAllData();
                  onShowSnackbar('All data cleared');
                  setSubView('index');
                }
              }}
              className="w-full py-2.5 text-xs font-bold text-black dark:text-white underline"
            >
              Reset all data
            </button>
          </div>

          {/* About Ormael version footer */}
          <div className="pt-8 pb-4 text-center text-xs text-[#6B6B6B] dark:text-[#9A9A9A]">
            Planner 1.0.0, by Ormael
          </div>
        </div>
      )}
    </div>
  );
}
