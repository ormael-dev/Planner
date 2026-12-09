import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { DAYS_OF_WEEK, formatDateISO, parseTimeToMinutes } from './dates.js';
import { silentModeService } from './silentMode.js';

class NotificationScheduler {
  constructor() {
    this.isNative = Capacitor.isNativePlatform();
    this.channelsInitialized = false;
  }

  // Generate 32-bit stable integer ID from prefix and entity ID
  generateNotificationId(type, entityId, subIndex = 0) {
    const key = `${type}:${entityId}:${subIndex}`;
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash << 5) - hash + key.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash % 2147483647);
  }

  async initChannels() {
    if (!this.isNative || this.channelsInitialized) return;

    try {
      await LocalNotifications.createChannel({
        id: 'classes',
        name: 'Class Reminders',
        description: 'Upcoming class alarms with room and start time',
        importance: 5,
        visibility: 1,
        sound: 'beep.wav',
        vibration: true
      });

      await LocalNotifications.createChannel({
        id: 'assignments',
        name: 'Task Due Dates',
        description: 'Reminders for assignment deadlines',
        importance: 4,
        visibility: 1,
        sound: 'beep.wav',
        vibration: true
      });

      await LocalNotifications.createChannel({
        id: 'exams',
        name: 'Exam Countdowns',
        description: 'Alerts before upcoming exams',
        importance: 5,
        visibility: 1,
        sound: 'beep.wav',
        vibration: true
      });

      await LocalNotifications.createChannel({
        id: 'campus',
        name: 'Campus Proximity',
        description: 'Notifies your schedule when you arrive near campus',
        importance: 5,
        visibility: 1,
        sound: 'beep.wav',
        vibration: true
      });

      await LocalNotifications.createChannel({
        id: 'study',
        name: 'Study Timer',
        description: 'Pomodoro phase completion notifications',
        importance: 4,
        visibility: 1,
        sound: 'beep.wav',
        vibration: true
      });

      this.channelsInitialized = true;
    } catch (e) {
      console.warn('Could not initialize notification channels:', e);
    }
  }

  async requestPermissions() {
    if (this.isNative) {
      try {
        const status = await LocalNotifications.requestPermissions();
        await this.initChannels();
        return status.display === 'granted';
      } catch (err) {
        console.warn('Failed to request native notification permissions:', err);
        return false;
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window) {
      const res = await Notification.requestPermission();
      return res === 'granted';
    }
    return false;
  }

  async checkPermissionStatus() {
    if (this.isNative) {
      try {
        const status = await LocalNotifications.checkPermissions();
        return status.display === 'granted';
      } catch {
        return false;
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission === 'granted';
    }
    return false;
  }

  async cancelItemNotifications(type, entityId, maxSubs = 25) {
    if (!this.isNative) return;
    try {
      const idsToCancel = [];
      for (let i = 0; i < maxSubs; i++) {
        idsToCancel.push({ id: this.generateNotificationId(type, entityId, i) });
      }
      await LocalNotifications.cancel({ notifications: idsToCancel });
    } catch (e) {
      console.warn(`Failed to cancel notifications for ${type} ${entityId}:`, e);
    }
  }

  // Schedule or reschedule all class session notifications
  async scheduleClassSessions({ sessions, courses, overrides, settings }) {
    if (!this.isNative) return;
    await this.initChannels();

    const leadMinutes = settings?.reminderLeadMinutes || 15;
    const todayISO = formatDateISO();

    for (const session of sessions) {
      const course = courses.find((c) => c.id === session.courseId);
      if (!course) continue;

      // Cancel existing
      await this.cancelItemNotifications('session', session.id);

      // Check today's override
      const override = overrides.find(
        (o) => o.sessionId === session.id && o.date === todayISO
      );
      if (override?.status === 'cancelled') {
        continue; // Skip cancelled session
      }

      const room = override?.newRoom || session.room || course.room || 'TBA';
      const startTime = override?.newStartTime || session.startTime;
      const [sh, sm] = startTime.split(':').map(Number);

      const notifId = this.generateNotificationId('session', session.id, 0);

      try {
        // Calculate reminder time and correct target weekday
        // session.dayOfWeek: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
        // Capacitor Weekday enum: 1 = Sun, 2 = Mon, 3 = Tue, 4 = Wed, 5 = Thu, 6 = Fri, 7 = Sat
        let targetMin = sh * 60 + sm - leadMinutes;
        let targetDay = session.dayOfWeek;
        if (targetMin < 0) {
          targetMin += 24 * 60;
          targetDay = (targetDay - 1 + 7) % 7;
        }
        const targetHour = Math.floor(targetMin / 60);
        const targetMinute = targetMin % 60;
        const capacitorWeekday = targetDay + 1;

        // Weekly repeating schedule
        await LocalNotifications.schedule({
          notifications: [
            {
              id: notifId,
              title: `${course.name} starts in ${leadMinutes}m`,
              body: `${course.name} starts at ${startTime}. Room: ${room}`,
              channelId: 'classes',
              sound: 'beep.wav',
              smallIcon: 'ic_stat_planner',
              schedule: {
                on: {
                  weekday: capacitorWeekday,
                  hour: targetHour,
                  minute: targetMinute
                },
                allowWhileIdle: true
              },
              actionTypeId: 'CLASS_REMINDER',
              extra: {
                courseId: course.id,
                sessionId: session.id,
                room
              }
            }
          ]
        });
      } catch (err) {
        console.warn('Error scheduling class session:', err);
      }
    }
  }

  // Schedule task reminders day-by-day leading up to deadline
  async scheduleAssignment({ assignment, course }) {
    if (!this.isNative || assignment.done || !assignment.dueDate) return;
    await this.initChannels();

    // Cancel previous notifications for this task first
    await this.cancelItemNotifications('assignment', assignment.id, 25);

    const dueParts = assignment.dueDate.split('-').map(Number);
    const dueDate = new Date(dueParts[0], dueParts[1] - 1, dueParts[2]);
    const now = new Date();
    const notificationsToSchedule = [];

    // 1. Day-by-Day Reminders (from 7 days down to 2 days before, every evening at 18:00)
    for (let daysLeft = 7; daysLeft >= 2; daysLeft--) {
      const reminderDate = new Date(dueDate);
      reminderDate.setDate(dueDate.getDate() - daysLeft);
      reminderDate.setHours(18, 0, 0, 0);

      if (reminderDate > now) {
        notificationsToSchedule.push({
          id: this.generateNotificationId('assignment', assignment.id, daysLeft),
          title: `Task in ${daysLeft} days: ${assignment.title}`,
          body: `${course ? course.name + ' • ' : ''}Due in ${daysLeft} days on ${assignment.dueDate}: ${assignment.title}`,
          channelId: 'assignments',
          sound: 'beep.wav',
          smallIcon: 'ic_stat_planner',
          schedule: { at: reminderDate, allowWhileIdle: true }
        });
      }
    }

    // 2. 1 day before at 18:00 (Tomorrow)
    const dayBefore = new Date(dueDate);
    dayBefore.setDate(dueDate.getDate() - 1);
    dayBefore.setHours(18, 0, 0, 0);
    if (dayBefore > now) {
      notificationsToSchedule.push({
        id: this.generateNotificationId('assignment', assignment.id, 1),
        title: `Task Due Tomorrow: ${assignment.title}`,
        body: `${course ? course.name + ' • ' : ''}Due tomorrow: ${assignment.title}`,
        channelId: 'assignments',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: dayBefore, allowWhileIdle: true }
      });
    }

    // 3. Day of due date - Morning at 08:00 AM
    const dayOfMorning = new Date(dueDate);
    dayOfMorning.setHours(8, 0, 0, 0);
    if (dayOfMorning > now) {
      notificationsToSchedule.push({
        id: this.generateNotificationId('assignment', assignment.id, 0),
        title: `Task Due Today: ${assignment.title}`,
        body: `${course ? course.name + ' • ' : ''}Due today: ${assignment.title}`,
        channelId: 'assignments',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: dayOfMorning, allowWhileIdle: true }
      });
    }

    // 4. Day of due date - Final Reminder at 16:30 (4:30 PM)
    const dayOfEvening = new Date(dueDate);
    dayOfEvening.setHours(16, 30, 0, 0);
    if (dayOfEvening > now) {
      notificationsToSchedule.push({
        id: this.generateNotificationId('assignment', assignment.id, 20),
        title: `Final Call: ${assignment.title}`,
        body: `${course ? course.name + ' • ' : ''}Remember to submit ${assignment.title} before deadline!`,
        channelId: 'assignments',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: dayOfEvening, allowWhileIdle: true }
      });
    }

    if (notificationsToSchedule.length > 0) {
      try {
        await LocalNotifications.schedule({ notifications: notificationsToSchedule });
      } catch (e) {
        console.warn('Error scheduling assignment notifications:', e);
      }
    }
  }

  // Schedule exam reminders day-by-day countdown
  async scheduleExam({ exam, course }) {
    if (!this.isNative || !exam.date) return;
    await this.initChannels();

    // Cancel previous notifications for this exam first
    await this.cancelItemNotifications('exam', exam.id, 25);

    const [y, m, d] = exam.date.split('-').map(Number);
    const [h, min] = (exam.time || '09:00').split(':').map(Number);
    const examDateTime = new Date(y, m - 1, d, h, min, 0);

    const now = new Date();
    const notifications = [];

    // 1. Day-by-Day Reminders (from 14 days down to 2 days before, every morning at 09:00 AM)
    for (let daysLeft = 14; daysLeft >= 2; daysLeft--) {
      const dailyReminder = new Date(examDateTime);
      dailyReminder.setDate(examDateTime.getDate() - daysLeft);
      dailyReminder.setHours(9, 0, 0, 0);

      if (dailyReminder > now) {
        notifications.push({
          id: this.generateNotificationId('exam', exam.id, daysLeft),
          title: `Exam in ${daysLeft} days: ${exam.title}`,
          body: `${course ? course.name + ' • ' : ''}${exam.title} is on ${exam.date} at ${exam.time || 'TBA'} in Room ${exam.room || 'TBA'}`,
          channelId: 'exams',
          sound: 'beep.wav',
          smallIcon: 'ic_stat_planner',
          schedule: { at: dailyReminder, allowWhileIdle: true }
        });
      }
    }

    // 2. 1 day before morning at 09:00 AM (Tomorrow)
    const oneDayMorning = new Date(examDateTime);
    oneDayMorning.setDate(examDateTime.getDate() - 1);
    oneDayMorning.setHours(9, 0, 0, 0);
    if (oneDayMorning > now) {
      notifications.push({
        id: this.generateNotificationId('exam', exam.id, 1),
        title: `Exam Tomorrow: ${exam.title}`,
        body: `${course ? course.name + ' • ' : ''}Tomorrow at ${exam.time || ''} in Room ${exam.room || 'TBA'}`,
        channelId: 'exams',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: oneDayMorning, allowWhileIdle: true }
      });
    }

    // 3. 1 day before evening at 19:00 (7:00 PM) final prep checklist
    const oneDayEvening = new Date(examDateTime);
    oneDayEvening.setDate(examDateTime.getDate() - 1);
    oneDayEvening.setHours(19, 0, 0, 0);
    if (oneDayEvening > now) {
      notifications.push({
        id: this.generateNotificationId('exam', exam.id, 21),
        title: `Final Prep: ${exam.title} is tomorrow`,
        body: `Starts at ${exam.time || '09:00'} (Room: ${exam.room || 'TBA'}). Review notes and get good sleep!`,
        channelId: 'exams',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: oneDayEvening, allowWhileIdle: true }
      });
    }

    // 4. Exam Day - Morning at 07:00 AM
    const examMorning = new Date(examDateTime);
    examMorning.setHours(7, 0, 0, 0);
    if (examMorning > now) {
      notifications.push({
        id: this.generateNotificationId('exam', exam.id, 0),
        title: `EXAM TODAY: ${exam.title}`,
        body: `Good luck! Starts at ${exam.time || '09:00'} in Room ${exam.room || 'TBA'}.`,
        channelId: 'exams',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: examMorning, allowWhileIdle: true }
      });
    }

    // 5. 2 hours before exam time
    const twoHours = new Date(examDateTime.getTime() - 2 * 60 * 60 * 1000);
    if (twoHours > now) {
      notifications.push({
        id: this.generateNotificationId('exam', exam.id, 22),
        title: `Exam in 2 Hours: ${exam.title}`,
        body: `${course ? course.name + ' • ' : ''}Starts at ${exam.time || ''}. Room: ${exam.room || 'TBA'}`,
        channelId: 'exams',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: twoHours, allowWhileIdle: true }
      });
    }

    // 6. 45 minutes before exam time (Heading to room)
    const fortyFiveMins = new Date(examDateTime.getTime() - 45 * 60 * 1000);
    if (fortyFiveMins > now) {
      notifications.push({
        id: this.generateNotificationId('exam', exam.id, 23),
        title: `Exam in 45m: ${exam.title}`,
        body: `Heading to Room ${exam.room || 'TBA'}? Starts in 45 minutes.`,
        channelId: 'exams',
        sound: 'beep.wav',
        smallIcon: 'ic_stat_planner',
        schedule: { at: fortyFiveMins, allowWhileIdle: true }
      });
    }

    if (notifications.length > 0) {
      try {
        await LocalNotifications.schedule({ notifications });
      } catch (e) {
        console.warn('Error scheduling exam notifications:', e);
      }
    }
  }

  // Trigger immediate campus proximity alert with audible sound
  async sendCampusAlert(classesList) {
    const title = "You're near campus";
    const body = classesList && classesList.length > 0
      ? `Today: ${classesList.map(c => `${c.courseName} at ${c.startTime} (Rm ${c.room})`).join(', ')}`
      : "You're near campus. No more classes scheduled for today.";

    // Play in-app / web alert chime immediately
    silentModeService.playAlertChime();

    if (this.isNative) {
      await this.initChannels();
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 999901,
              title,
              body,
              channelId: 'campus',
              sound: 'beep.wav',
              smallIcon: 'ic_stat_planner',
              schedule: { at: new Date(Date.now() + 300) }
            }
          ]
        });
      } catch (err) {
        console.warn('Failed to schedule native campus alert:', err);
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
    return { title, body };
  }

  // Study timer completed
  async sendStudyNotification(isBreak, courseName) {
    const title = isBreak ? 'Break completed' : 'Focus session finished';
    const body = isBreak
      ? `Ready to get back to studying?`
      : `Great work on ${courseName || 'your session'}! Take a short rest.`;

    silentModeService.playAlertChime();

    if (this.isNative) {
      await this.initChannels();
      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 888801,
              title,
              body,
              channelId: 'study',
              sound: 'beep.wav',
              smallIcon: 'ic_stat_planner',
              schedule: { at: new Date(Date.now() + 100) }
            }
          ]
        });
      } catch (err) {
        console.warn('Failed to schedule native study notification:', err);
      }
    } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  }
}

export const scheduler = new NotificationScheduler();
