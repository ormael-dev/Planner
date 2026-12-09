// Date and time utilities for Planner

export const DAYS_OF_WEEK = [
  { id: 1, name: 'Monday', short: 'Mon' },
  { id: 2, name: 'Tuesday', short: 'Tue' },
  { id: 3, name: 'Wednesday', short: 'Wed' },
  { id: 4, name: 'Thursday', short: 'Thu' },
  { id: 5, name: 'Friday', short: 'Fri' },
  { id: 6, name: 'Saturday', short: 'Sat' },
  { id: 0, name: 'Sunday', short: 'Sun' }
];

export function getTodayDayOfWeek() {
  const d = new Date();
  return d.getDay(); // 0 is Sunday, 1 is Monday ... 6 is Saturday
}

export function formatDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTime24(timeStr) {
  if (!timeStr) return '';
  return timeStr.slice(0, 5);
}

export function formatHumanDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

export function isSameDay(dateStr1, dateStr2) {
  return dateStr1 === dateStr2;
}

export function isPastDate(dateStr) {
  const today = formatDateISO();
  return dateStr < today;
}

export function isDueThisWeek(dateStr) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  // Calculate end of week (Sunday)
  const currentDay = today.getDay(); // 0 Sun, 1 Mon...
  const daysUntilSunday = currentDay === 0 ? 0 : 7 - currentDay;
  const endOfWeek = new Date(today);
  endOfWeek.setDate(today.getDate() + daysUntilSunday);
  
  const target = new Date(dateStr + 'T00:00:00');
  return target >= today && target <= endOfWeek;
}

export function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getCountdown(targetDateStr, targetTimeStr) {
  const target = new Date(`${targetDateStr}T${targetTimeStr || '00:00'}:00`);
  const now = new Date();
  const diffMs = target.getTime() - now.getTime();

  if (diffMs <= 0) {
    return { isPast: true, text: 'Now', totalHours: 0, days: 0, hours: 0, minutes: 0 };
  }

  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  let text = '';
  if (days > 0) {
    text = `${days}d ${hours}h`;
  } else if (hours > 0) {
    text = `${hours}h ${minutes}m`;
  } else {
    text = `${minutes}m`;
  }

  return { isPast: false, text, totalHours, days, hours, minutes };
}

// Haversine formula to compute distance between two coords in meters
export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const toRad = (x) => (x * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaPhi = toRad(lat2 - lat1);
  const deltaLambda = toRad(lon2 - lon1);

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// RFC 5545 ICS special character sanitization to prevent injection
function escapeICS(text) {
  if (!text) return '';
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

// Export timetable to iCalendar (.ics) format
export function generateICS({ courses, sessions, semester }) {
  let ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ormael//Planner College App//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];

  const dayMap = { 0: 'SU', 1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR', 6: 'SA' };

  sessions.forEach(session => {
    const course = courses.find(c => c.id === session.courseId);
    if (!course) return;

    const [startH, startM] = session.startTime.split(':');
    const [endH, endM] = session.endTime.split(':');
    const byDay = dayMap[session.dayOfWeek];

    // Find the next occurrence date
    const today = new Date();
    const currentDay = today.getDay();
    const dayDiff = (session.dayOfWeek - currentDay + 7) % 7;
    const firstDate = new Date(today);
    firstDate.setDate(today.getDate() + dayDiff);
    const dateFormatted = formatDateISO(firstDate).replace(/-/g, '');

    const dtStart = `${dateFormatted}T${startH}${startM}00`;
    const dtEnd = `${dateFormatted}T${endH}${endM}00`;

    ics.push('BEGIN:VEVENT');
    ics.push(`UID:session-${encodeURIComponent(session.id)}@ormael.planner`);
    ics.push(`SUMMARY:${escapeICS(course.name)}${course.code ? ` (${escapeICS(course.code)})` : ''}`);
    ics.push(`LOCATION:${escapeICS(session.room || course.room || '')}`);
    ics.push(`DESCRIPTION:Teacher: ${escapeICS(course.teacher || 'N/A')}`);
    ics.push(`DTSTART:${dtStart}`);
    ics.push(`DTEND:${dtEnd}`);
    ics.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
    ics.push('END:VEVENT');
  });

  ics.push('END:VCALENDAR');
  return ics.join('\r\n');
}
