import { useState, useEffect, useCallback, useMemo, createContext, useContext } from 'react';
import { db } from '../lib/db.js';
import { scheduler } from '../lib/notifications.js';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => db.getSnapshot());

  const applySnapshot = useCallback((data) => {
    if (!data) return;
    setSnapshot({
      ...data,
      semesters: [...(data.semesters || [])],
      courses: [...(data.courses || [])],
      sessions: [...(data.sessions || [])],
      overrides: [...(data.overrides || [])],
      assignments: [...(data.assignments || [])],
      exams: [...(data.exams || [])],
      attendance: [...(data.attendance || [])],
      studyLogs: [...(data.studyLogs || [])],
      settings: { ...(data.settings || {}) }
    });
  }, []);

  const refreshSnapshot = useCallback(() => {
    applySnapshot(db.getSnapshot());
  }, [applySnapshot]);

  useEffect(() => {
    // Subscribe first so no notification is missed
    const unsubscribe = db.subscribe((newData) => {
      applySnapshot(newData);
    });

    db.init().then((data) => {
      applySnapshot(data);
    });

    return unsubscribe;
  }, [applySnapshot]);

  const activeSemester = useMemo(() => {
    const semesters = snapshot.semesters || [];
    const active = semesters.find((s) => s.isActive && !s.isArchived);
    if (active) return active;

    // Fallback: Use the first semester if none is active
    if (semesters.length > 0) return semesters[0];

    // Virtual default semester
    return { id: 'sem-current', name: 'Semester 1', isActive: true };
  }, [snapshot.semesters]);

  const activeCourses = useMemo(() => {
    const courses = snapshot.courses || [];
    if (!activeSemester) return courses;
    return courses.filter(
      (c) => !c.semesterId || c.semesterId === activeSemester.id || (snapshot.semesters?.length || 0) <= 1
    );
  }, [snapshot.courses, activeSemester, snapshot.semesters]);

  const courseMap = useMemo(() => {
    const map = new Map();
    for (const c of snapshot.courses || []) {
      map.set(c.id, c);
    }
    return map;
  }, [snapshot.courses]);

  const activeSessions = useMemo(() => {
    const sessions = snapshot.sessions || [];
    if (activeCourses.length === 0) return sessions;
    const courseIds = new Set(activeCourses.map((c) => c.id));
    return sessions.filter(
      (s) => !s.courseId || courseIds.has(s.courseId) || (snapshot.semesters?.length || 0) <= 1
    );
  }, [snapshot.sessions, activeCourses, snapshot.semesters]);

  const activeAssignments = useMemo(() => {
    const asgs = snapshot.assignments || [];
    if (activeCourses.length === 0) return asgs;
    const courseIds = new Set(activeCourses.map((c) => c.id));
    return asgs.filter(
      (a) => !a.courseId || courseIds.has(a.courseId) || (snapshot.semesters?.length || 0) <= 1
    );
  }, [snapshot.assignments, activeCourses, snapshot.semesters]);

  const activeExams = useMemo(() => {
    const exams = snapshot.exams || [];
    if (activeCourses.length === 0) return exams;
    const courseIds = new Set(activeCourses.map((c) => c.id));
    return exams.filter(
      (e) => !e.courseId || courseIds.has(e.courseId) || (snapshot.semesters?.length || 0) <= 1
    );
  }, [snapshot.exams, activeCourses, snapshot.semesters]);

  const triggerReschedule = useCallback(async () => {
    try {
      await scheduler.scheduleClassSessions({
        sessions: snapshot.sessions,
        courses: snapshot.courses,
        overrides: snapshot.overrides,
        settings: snapshot.settings
      });
    } catch (e) {
      console.warn('Reschedule failed:', e);
    }
  }, [snapshot]);

  const saveCourse = useCallback(
    async (course) => {
      const courseWithSem = {
        ...course,
        semesterId: course.semesterId || activeSemester?.id || 'sem-current'
      };
      const saved = await db.saveCourse(courseWithSem);
      refreshSnapshot();
      triggerReschedule();
      return saved;
    },
    [activeSemester, refreshSnapshot, triggerReschedule]
  );

  const deleteCourse = useCallback(
    async (id) => {
      const deleted = await db.deleteCourse(id);
      refreshSnapshot();
      triggerReschedule();
      return deleted;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const saveSession = useCallback(
    async (session) => {
      const saved = await db.saveSession(session);
      refreshSnapshot();
      triggerReschedule();
      return saved;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const deleteSession = useCallback(
    async (id) => {
      await scheduler.cancelItemNotifications('session', id);
      const deleted = await db.deleteSession(id);
      refreshSnapshot();
      triggerReschedule();
      return deleted;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const saveOverride = useCallback(
    async (override) => {
      const res = await db.saveOverride(override);
      refreshSnapshot();
      triggerReschedule();
      return res;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const removeOverride = useCallback(
    async (sessionId, date) => {
      const res = await db.removeOverride(sessionId, date);
      refreshSnapshot();
      triggerReschedule();
      return res;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const saveAssignment = useCallback(
    async (asg) => {
      const saved = await db.saveAssignment(asg);
      refreshSnapshot();
      const course = courseMap.get(saved.courseId);
      if (saved.done) {
        await scheduler.cancelItemNotifications('assignment', saved.id);
      } else {
        await scheduler.scheduleAssignment({ assignment: saved, course });
      }
      return saved;
    },
    [courseMap, refreshSnapshot]
  );

  const toggleAssignment = useCallback(
    async (id) => {
      const target = (snapshot.assignments || []).find((a) => a.id === id);
      if (!target) return;
      const updated = { ...target, done: !target.done };
      return saveAssignment(updated);
    },
    [snapshot.assignments, saveAssignment]
  );

  const deleteAssignment = useCallback(
    async (id) => {
      await scheduler.cancelItemNotifications('assignment', id);
      const res = await db.deleteAssignment(id);
      refreshSnapshot();
      return res;
    },
    [refreshSnapshot]
  );

  const saveExam = useCallback(
    async (exam) => {
      const saved = await db.saveExam(exam);
      refreshSnapshot();
      const course = courseMap.get(saved.courseId);
      await scheduler.scheduleExam({ exam: saved, course });
      return saved;
    },
    [courseMap, refreshSnapshot]
  );

  const deleteExam = useCallback(
    async (id) => {
      await scheduler.cancelItemNotifications('exam', id);
      const res = await db.deleteExam(id);
      refreshSnapshot();
      return res;
    },
    [refreshSnapshot]
  );

  const recordAttendance = useCallback(
    async (sessionId, date, status) => {
      const res = await db.recordAttendance(sessionId, date, status);
      refreshSnapshot();
      return res;
    },
    [refreshSnapshot]
  );

  const addStudyLog = useCallback(
    async (courseId, date, minutes) => {
      const res = await db.addStudyLog(courseId, date, minutes);
      refreshSnapshot();
      return res;
    },
    [refreshSnapshot]
  );

  const updateSettings = useCallback(
    async (partial) => {
      const updated = await db.updateSettings(partial);
      refreshSnapshot();
      triggerReschedule();
      return updated;
    },
    [refreshSnapshot, triggerReschedule]
  );

  const loadDemoData = useCallback(async () => {
    const res = await db.resetToDemoData();
    refreshSnapshot();
    triggerReschedule();
    return res;
  }, [refreshSnapshot, triggerReschedule]);

  const clearAllData = useCallback(async () => {
    const res = await db.clearAllData();
    refreshSnapshot();
    return res;
  }, [refreshSnapshot]);

  const saveSemester = useCallback(async (sem) => {
    const res = await db.saveSemester(sem);
    refreshSnapshot();
    return res;
  }, [refreshSnapshot]);

  const setActiveSemester = useCallback(async (id) => {
    const res = await db.setActiveSemester(id);
    refreshSnapshot();
    return res;
  }, [refreshSnapshot]);

  const archiveSemester = useCallback(async (id, isArchived) => {
    const res = await db.archiveSemester(id, isArchived);
    refreshSnapshot();
    return res;
  }, [refreshSnapshot]);

  const value = {
    snapshot,
    activeSemester,
    activeCourses,
    activeSessions,
    activeAssignments,
    activeExams,
    overrides: snapshot.overrides || [],
    attendance: snapshot.attendance || [],
    studyLogs: snapshot.studyLogs || [],
    settings: snapshot.settings,
    courseMap,
    actions: {
      saveCourse,
      deleteCourse,
      saveSession,
      deleteSession,
      saveOverride,
      removeOverride,
      saveAssignment,
      toggleAssignment,
      deleteAssignment,
      saveExam,
      deleteExam,
      recordAttendance,
      addStudyLog,
      updateSettings,
      loadDemoData,
      clearAllData,
      saveSemester,
      setActiveSemester,
      archiveSemester,
      exportBackup: () => db.exportBackup(),
      validateAndImportBackup: (json) => db.validateAndImportBackup(json)
    }
  };

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}
