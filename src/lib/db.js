import { Preferences } from '@capacitor/preferences';
import { getDemoData, getCleanAppData } from './demoData.js';

const STORAGE_KEY = 'planner_app_db_v1';

class Database {
  constructor() {
    this.cache = null;
    this.isReady = false;
    this.initPromise = null;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    // Publish fresh references so React memoized selectors recompute after
    // an in-place database mutation (courses, exams, settings, etc.).
    const snapshot = this.cache
      ? {
          ...this.cache,
          semesters: [...(this.cache.semesters || [])],
          courses: [...(this.cache.courses || [])],
          sessions: [...(this.cache.sessions || [])],
          overrides: [...(this.cache.overrides || [])],
          assignments: [...(this.cache.assignments || [])],
          exams: [...(this.cache.exams || [])],
          attendance: [...(this.cache.attendance || [])],
          studyLogs: [...(this.cache.studyLogs || [])],
          settings: { ...(this.cache.settings || {}) }
        }
      : this.cache;
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (e) {
        console.error('Error in db listener:', e);
      }
    }
  }

  async init() {
    if (this.isReady && this.cache) return this.cache;

    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {

      try {
      const { value } = await Preferences.get({ key: STORAGE_KEY });
      if (value) {
        this.cache = JSON.parse(value);
      } else {
        // Fresh install: start clean as a new app
        this.cache = getCleanAppData();
        await this.persist();
      }
      } catch (err) {
      console.warn('Failed to read from Preferences, using localStorage/memory fallback:', err);
      const localVal = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
      if (localVal) {
        try {
          this.cache = JSON.parse(localVal);
        } catch {
          this.cache = getCleanAppData();
        }
      } else {
        this.cache = getCleanAppData();
      }
      }

      this.isReady = true;
      this.notify();
      return this.cache;
    })();

    try {
      return await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async persist() {
    if (!this.cache) return;
    this.notify();
    const json = JSON.stringify(this.cache);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, json);
      } catch (e) {
        console.warn('localStorage setItem failed:', e);
      }
    }
    try {
      await Preferences.set({ key: STORAGE_KEY, value: json });
    } catch {
      // Fallback
    }
  }

  getSnapshot() {
    return this.cache || getCleanAppData();
  }

  // Active semester helper
  getActiveSemester() {
    const data = this.getSnapshot();
    const active = data.semesters.find((s) => s.isActive && !s.isArchived);
    if (active) return active;

    // Fallback: return first semester if available
    if (data.semesters && data.semesters.length > 0) {
      return data.semesters[0];
    }

    // Extreme fallback: return a default object to avoid null pointers in semesterId
    return { id: 'default-sem', name: 'Default Semester', isActive: true };
  }

  // ================= SEMESTERS =================
  async getSemesters(includeArchived = false) {
    await this.init();
    if (includeArchived) return this.cache.semesters;
    return this.cache.semesters.filter((s) => !s.isArchived);
  }

  async saveSemester(semester) {
    await this.init();
    const idx = this.cache.semesters.findIndex((s) => s.id === semester.id);
    if (idx >= 0) {
      this.cache.semesters[idx] = { ...this.cache.semesters[idx], ...semester };
    } else {
      this.cache.semesters.push({
        ...semester,
        id: semester.id || 'sem-' + Date.now()
      });
    }
    await this.persist();
    return this.cache.semesters;
  }

  async setActiveSemester(id) {
    await this.init();
    this.cache.semesters = this.cache.semesters.map((s) => ({
      ...s,
      isActive: s.id === id
    }));
    await this.persist();
  }

  async archiveSemester(id, isArchived = true) {
    await this.init();
    this.cache.semesters = this.cache.semesters.map((s) =>
      s.id === id ? { ...s, isArchived, isActive: isArchived ? false : s.isActive } : s
    );
    await this.persist();
  }

  // ================= COURSES =================
  async getCourses(semesterId) {
    await this.init();
    const semId = semesterId || this.getActiveSemester()?.id;
    return this.cache.courses.filter((c) => c.semesterId === semId);
  }

  async saveCourse(course) {
    await this.init();
    const semId = course.semesterId || this.getActiveSemester()?.id;
    const courseToSave = { ...course, semesterId: semId };

    const idx = this.cache.courses.findIndex((c) => c.id === courseToSave.id);
    if (idx >= 0) {
      this.cache.courses[idx] = { ...this.cache.courses[idx], ...courseToSave };
    } else {
      courseToSave.id = courseToSave.id || 'course-' + Date.now();
      this.cache.courses.push(courseToSave);
    }
    await this.persist();
    return courseToSave;
  }

  async deleteCourse(courseId) {
    await this.init();
    const deletedCourse = this.cache.courses.find((c) => c.id === courseId);
    this.cache.courses = this.cache.courses.filter((c) => c.id !== courseId);
    // Cascade remove sessions, overrides, assignments, exams
    const sessionIds = this.cache.sessions.filter((s) => s.courseId === courseId).map((s) => s.id);
    this.cache.sessions = this.cache.sessions.filter((s) => s.courseId !== courseId);
    this.cache.overrides = this.cache.overrides.filter((o) => !sessionIds.includes(o.sessionId));
    this.cache.assignments = this.cache.assignments.filter((a) => a.courseId !== courseId);
    this.cache.exams = this.cache.exams.filter((e) => e.courseId !== courseId);
    await this.persist();
    return deletedCourse;
  }

  // ================= CLASS SESSIONS =================
  async getSessions(semesterId) {
    await this.init();
    const courses = await this.getCourses(semesterId);
    const courseIds = new Set(courses.map((c) => c.id));
    return this.cache.sessions.filter((s) => courseIds.has(s.courseId));
  }

  async saveSession(session) {
    await this.init();
    const idx = this.cache.sessions.findIndex((s) => s.id === session.id);
    let saved;
    if (idx >= 0) {
      saved = { ...this.cache.sessions[idx], ...session };
      this.cache.sessions[idx] = saved;
    } else {
      saved = { ...session, id: session.id || 'sess-' + Date.now() };
      this.cache.sessions.push(saved);
    }
    await this.persist();
    return saved;
  }

  async deleteSession(sessionId) {
    await this.init();
    const deleted = this.cache.sessions.find((s) => s.id === sessionId);
    this.cache.sessions = this.cache.sessions.filter((s) => s.id !== sessionId);
    this.cache.overrides = this.cache.overrides.filter((o) => o.sessionId !== sessionId);
    this.cache.attendance = this.cache.attendance.filter((a) => a.sessionId !== sessionId);
    await this.persist();
    return deleted;
  }

  // ================= SESSION OVERRIDES =================
  async getOverrides() {
    await this.init();
    return this.cache.overrides;
  }

  async saveOverride(override) {
    await this.init();
    const idx = this.cache.overrides.findIndex(
      (o) => o.sessionId === override.sessionId && o.date === override.date
    );
    if (idx >= 0) {
      this.cache.overrides[idx] = { ...this.cache.overrides[idx], ...override };
    } else {
      this.cache.overrides.push({
        ...override,
        id: override.id || 'ovr-' + Date.now()
      });
    }
    await this.persist();
    return this.cache.overrides;
  }

  async removeOverride(sessionId, date) {
    await this.init();
    this.cache.overrides = this.cache.overrides.filter(
      (o) => !(o.sessionId === sessionId && o.date === date)
    );
    await this.persist();
  }

  // ================= ASSIGNMENTS =================
  async getAssignments(semesterId) {
    await this.init();
    const courses = await this.getCourses(semesterId);
    const courseIds = new Set(courses.map((c) => c.id));
    return this.cache.assignments.filter((a) => courseIds.has(a.courseId));
  }

  async saveAssignment(assignment) {
    await this.init();
    const idx = this.cache.assignments.findIndex((a) => a.id === assignment.id);
    let saved;
    if (idx >= 0) {
      saved = { ...this.cache.assignments[idx], ...assignment };
      this.cache.assignments[idx] = saved;
    } else {
      saved = {
        ...assignment,
        id: assignment.id || 'asg-' + Date.now(),
        done: assignment.done || false
      };
      this.cache.assignments.push(saved);
    }
    await this.persist();
    return saved;
  }

  async deleteAssignment(id) {
    await this.init();
    const deleted = this.cache.assignments.find((a) => a.id === id);
    this.cache.assignments = this.cache.assignments.filter((a) => a.id !== id);
    await this.persist();
    return deleted;
  }

  // ================= EXAMS =================
  async getExams(semesterId) {
    await this.init();
    const courses = await this.getCourses(semesterId);
    const courseIds = new Set(courses.map((c) => c.id));
    return this.cache.exams.filter((e) => courseIds.has(e.courseId));
  }

  async saveExam(exam) {
    await this.init();
    const idx = this.cache.exams.findIndex((e) => e.id === exam.id);
    let saved;
    if (idx >= 0) {
      saved = { ...this.cache.exams[idx], ...exam };
      this.cache.exams[idx] = saved;
    } else {
      saved = { ...exam, id: exam.id || 'exam-' + Date.now() };
      this.cache.exams.push(saved);
    }
    await this.persist();
    return saved;
  }

  async deleteExam(id) {
    await this.init();
    const deleted = this.cache.exams.find((e) => e.id === id);
    this.cache.exams = this.cache.exams.filter((e) => e.id !== id);
    await this.persist();
    return deleted;
  }

  // ================= ATTENDANCE =================
  async getAttendance() {
    await this.init();
    return this.cache.attendance;
  }

  async recordAttendance(sessionId, date, status) {
    await this.init();
    const idx = this.cache.attendance.findIndex(
      (a) => a.sessionId === sessionId && a.date === date
    );
    if (idx >= 0) {
      this.cache.attendance[idx].status = status;
    } else {
      this.cache.attendance.push({
        id: 'att-' + Date.now(),
        sessionId,
        date,
        status
      });
    }
    await this.persist();
    return this.cache.attendance;
  }

  // ================= STUDY LOGS =================
  async getStudyLogs() {
    await this.init();
    return this.cache.studyLogs || [];
  }

  async addStudyLog(courseId, date, minutes) {
    await this.init();
    if (!this.cache.studyLogs) this.cache.studyLogs = [];
    this.cache.studyLogs.push({
      id: 'stl-' + Date.now(),
      courseId,
      date,
      minutes
    });
    await this.persist();
    return this.cache.studyLogs;
  }

  // ================= SETTINGS =================
  async getSettings() {
    await this.init();
    return (
      this.cache.settings || {
        reminderLeadMinutes: 15,
        attendanceLimit: 75,
        alertDistance: 150,
        proximityEnabled: true,
        campusLat: 0,
        campusLng: 0,
        campusLink: '',
        silentReminderEnabled: true,
        campusVoiceEnabled: true,
        mutePhoneOnlyWithHeadset: true,
        autoAttendanceEnabled: true,
        theme: 'auto',
        gradeScale: '4.0'
      }
    );
  }

  async updateSettings(partial) {
    await this.init();
    this.cache.settings = { ...this.cache.settings, ...partial };
    await this.persist();
    return this.cache.settings;
  }

  // ================= BACKUP & RESTORE =================
  async exportBackup() {
    await this.init();
    return {
      version: '1.0.0',
      appName: 'Planner',
      exportedAt: new Date().toISOString(),
      data: this.cache
    };
  }

  async validateAndImportBackup(backupJsonString) {
    if (!backupJsonString || typeof backupJsonString !== 'string') {
      throw new Error('Backup input must be a valid JSON string.');
    }
    if (backupJsonString.length > 50 * 1024 * 1024) {
      throw new Error('Backup file exceeds maximum allowed size (50MB).');
    }

    let parsed;
    try {
      parsed = JSON.parse(backupJsonString);
    } catch {
      throw new Error('Invalid JSON format.');
    }

    const payload = parsed.data || parsed;
    if (!payload || typeof payload !== 'object') {
      throw new Error('Backup format invalid: payload is not an object.');
    }
    if (!payload.semesters || !Array.isArray(payload.semesters)) {
      throw new Error('Backup format invalid: missing semesters array.');
    }
    if (!payload.courses || !Array.isArray(payload.courses)) {
      throw new Error('Backup format invalid: missing courses array.');
    }

    // Sanitize and whitelist schema
    const cleanPayload = {
      semesters: Array.isArray(payload.semesters) ? payload.semesters : [],
      courses: Array.isArray(payload.courses) ? payload.courses : [],
      sessions: Array.isArray(payload.sessions) ? payload.sessions : [],
      overrides: Array.isArray(payload.overrides) ? payload.overrides : [],
      assignments: Array.isArray(payload.assignments) ? payload.assignments : [],
      exams: Array.isArray(payload.exams) ? payload.exams : [],
      attendance: Array.isArray(payload.attendance) ? payload.attendance : [],
      studyLogs: Array.isArray(payload.studyLogs) ? payload.studyLogs : [],
      settings: typeof payload.settings === 'object' && payload.settings !== null
        ? { ...getCleanAppData().settings, ...payload.settings }
        : getCleanAppData().settings
    };

    const summary = {
      semestersCount: cleanPayload.semesters.length,
      coursesCount: cleanPayload.courses.length,
      sessionsCount: cleanPayload.sessions.length,
      assignmentsCount: cleanPayload.assignments.length,
      examsCount: cleanPayload.exams.length
    };

    return {
      isValid: true,
      summary,
      apply: async () => {
        this.cache = cleanPayload;
        await this.persist();
      }
    };
  }

  async resetToDemoData() {
    this.cache = getDemoData();
    await this.persist();
    return this.cache;
  }

  async clearAllData() {
    this.cache = getCleanAppData();
    await this.persist();
    return this.cache;
  }
}

export const db = new Database();
