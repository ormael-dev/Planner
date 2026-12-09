import { formatDateISO } from './dates.js';

export function getCleanAppData() {
  const todayISO = formatDateISO(new Date());
  return {
    semesters: [
      {
        id: 'sem-current',
        name: 'Semester 1',
        startDate: todayISO,
        endDate: '',
        isActive: true,
        isArchived: false
      }
    ],
    courses: [],
    sessions: [],
    overrides: [],
    assignments: [],
    exams: [],
    attendance: [],
    studyLogs: [],
    settings: {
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
  };
}

export function getDemoData() {
  const today = new Date();
  const todayISO = formatDateISO(today);

  // Calculate day offsets
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const tomorrowISO = formatDateISO(tomorrow);

  const in3Days = new Date(today);
  in3Days.setDate(today.getDate() + 3);
  const in3DaysISO = formatDateISO(in3Days);

  const in10Days = new Date(today);
  in10Days.setDate(today.getDate() + 10);
  const in10DaysISO = formatDateISO(in10Days);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayISO = formatDateISO(yesterday);

  const currentDayOfWeek = today.getDay(); // 0 is Sun, 1 is Mon...

  return {
    semesters: [
      {
        id: 'sem-fall-2026',
        name: 'Fall 2026',
        startDate: '2026-09-01',
        endDate: '2026-12-20',
        isActive: true,
        isArchived: false
      },
      {
        id: 'sem-spring-2026',
        name: 'Spring 2026',
        startDate: '2026-01-15',
        endDate: '2026-05-25',
        isActive: false,
        isArchived: true
      }
    ],
    courses: [
      {
        id: 'course-cs201',
        semesterId: 'sem-fall-2026',
        name: 'Data Structures & Algorithms',
        code: 'CS 201',
        teacher: 'Dr. Alan Vance',
        room: 'B-204',
        mark: 'solid',
        creditHours: 4,
        grade: 'A'
      },
      {
        id: 'course-math215',
        semesterId: 'sem-fall-2026',
        name: 'Linear Algebra',
        code: 'MATH 215',
        teacher: 'Prof. Sarah Lin',
        room: 'M-101',
        mark: 'striped',
        creditHours: 3,
        grade: 'A-'
      },
      {
        id: 'course-phys150',
        semesterId: 'sem-fall-2026',
        name: 'Physics Lab II',
        code: 'PHYS 150',
        teacher: 'Dr. Marcus Weber',
        room: 'Sci-Lab 3',
        mark: 'dotted',
        creditHours: 2,
        grade: 'B+'
      },
      {
        id: 'course-eng102',
        semesterId: 'sem-fall-2026',
        name: 'Technical Writing',
        code: 'ENG 102',
        teacher: 'Ms. Clara Evans',
        room: 'H-312',
        mark: 'outlined',
        creditHours: 3,
        grade: 'A'
      }
    ],
    sessions: [
      // CS 201: Mon, Wed, Fri
      {
        id: 'sess-cs201-1',
        courseId: 'course-cs201',
        dayOfWeek: 1, // Mon
        startTime: '09:00',
        endTime: '10:30',
        room: 'B-204'
      },
      {
        id: 'sess-cs201-2',
        courseId: 'course-cs201',
        dayOfWeek: 3, // Wed
        startTime: '09:00',
        endTime: '10:30',
        room: 'B-204'
      },
      {
        id: 'sess-cs201-3',
        courseId: 'course-cs201',
        dayOfWeek: 5, // Fri
        startTime: '09:00',
        endTime: '10:30',
        room: 'B-204'
      },
      // Guarantee at least 2 sessions match today's day of week so Today tab is populated immediately!
      {
        id: 'sess-today-1',
        courseId: 'course-math215',
        dayOfWeek: currentDayOfWeek,
        startTime: '10:45',
        endTime: '12:15',
        room: 'M-101'
      },
      {
        id: 'sess-today-2',
        courseId: 'course-phys150',
        dayOfWeek: currentDayOfWeek,
        startTime: '13:30',
        endTime: '15:30',
        room: 'Sci-Lab 3'
      },
      {
        id: 'sess-today-3',
        courseId: 'course-eng102',
        dayOfWeek: (currentDayOfWeek + 1) % 7,
        startTime: '11:00',
        endTime: '12:30',
        room: 'H-312'
      }
    ],
    overrides: [
      {
        id: 'ovr-1',
        sessionId: 'sess-today-2',
        date: todayISO,
        status: 'changed',
        newRoom: 'Sci-Lab 1 (Auditorium)',
        newStartTime: '13:45',
        newEndTime: '15:45'
      }
    ],
    assignments: [
      {
        id: 'asg-1',
        courseId: 'course-cs201',
        title: 'Implement Red-Black Tree Balance Logic',
        notes: 'Include test cases for rotation edge conditions.',
        dueDate: todayISO,
        priority: 'high',
        done: false
      },
      {
        id: 'asg-2',
        courseId: 'course-math215',
        title: 'Problem Set 4: Eigenvalues & Transformations',
        notes: 'Odd numbers only from Chapter 5.',
        dueDate: tomorrowISO,
        priority: 'normal',
        done: false
      },
      {
        id: 'asg-3',
        courseId: 'course-eng102',
        title: 'Draft Project Proposal Specification',
        notes: '3 pages maximum, IEEE format.',
        dueDate: in3DaysISO,
        priority: 'low',
        done: false
      },
      {
        id: 'asg-4',
        courseId: 'course-phys150',
        title: 'Optics Calibration Lab Report',
        notes: 'Graph error margins in figures 2 and 4.',
        dueDate: yesterdayISO,
        priority: 'normal',
        done: true
      }
    ],
    exams: [
      {
        id: 'exam-1',
        courseId: 'course-math215',
        title: 'Midterm: Vector Spaces & Matrices',
        date: in3DaysISO,
        time: '10:00',
        room: 'Hall A',
        notes: 'Non-programmable calculator allowed. Bring student ID.'
      },
      {
        id: 'exam-2',
        courseId: 'course-cs201',
        title: 'Midterm 2: Graph Algorithms & Trees',
        date: in10DaysISO,
        time: '14:00',
        room: 'B-108',
        notes: 'Closed book. 90 minutes duration.'
      }
    ],
    attendance: [
      { id: 'att-1', sessionId: 'sess-cs201-1', date: yesterdayISO, status: 'present' },
      { id: 'att-2', sessionId: 'sess-today-1', date: yesterdayISO, status: 'present' },
      { id: 'att-3', sessionId: 'sess-today-2', date: yesterdayISO, status: 'late' },
      { id: 'att-4', sessionId: 'sess-cs201-2', date: '2026-10-15', status: 'absent' }
    ],
    studyLogs: [
      { id: 'stl-1', courseId: 'course-cs201', date: todayISO, minutes: 50 },
      { id: 'stl-2', courseId: 'course-math215', date: todayISO, minutes: 25 },
      { id: 'stl-3', courseId: 'course-phys150', date: yesterdayISO, minutes: 45 },
      { id: 'stl-4', courseId: 'course-cs201', date: yesterdayISO, minutes: 60 }
    ],
    settings: {
      reminderLeadMinutes: 15,
      attendanceLimit: 75,
      alertDistance: 150,
      proximityEnabled: true,
      campusLat: 37.422,
      campusLng: -122.084,
      campusLink: 'https://www.google.com/maps/@37.422000,-122.084000,16z',
      silentReminderEnabled: true,
      campusVoiceEnabled: true,
      mutePhoneOnlyWithHeadset: true,
      autoAttendanceEnabled: true,
      theme: 'auto',
      gradeScale: '4.0'
    }
  };
}
