# Build prompt: "Planner" by Ormael (Android college planner)

You are a senior mobile developer. Build the complete app described below from scratch. Work through it in the phases at the bottom, finish each phase fully, and do not ask me for confirmation between phases. Give me every file in full and every command to run.

---

## 1. Product

- **App name:** Planner
- **Publisher / developer:** Ormael
- **Android package id:** `com.ormael.planner`
- **Audience:** one college student who needs to know which class, which room, and what is due, at the right moment.
- **Platform:** Android APK. Fully offline. All data stored locally on the device. No accounts, no server, no analytics.
- **Version:** 1.0.0. Show "Planner 1.0.0, by Ormael" at the bottom of Settings.

## 2. Tech stack

- React + Vite (JavaScript) wrapped with Capacitor.
- Tailwind CSS for styling.
- Storage: `@capacitor-community/sqlite`, or `@capacitor/preferences` if SQLite is too heavy. Pick one and keep all storage code in a single `db` module so it can be swapped.
- Notifications: `@capacitor/local-notifications` (scheduled, repeating, works when the app is closed).
- Background location: `@capacitor-community/background-geolocation`.
- Sharing / backup: `@capacitor/share` and `@capacitor/filesystem`.
- Folder structure: `src/screens`, `src/components`, `src/lib` (db, notifications, geo, dates, backup), `src/store`.

## 3. Design direction (strict black and white)

The app must feel designed by a person, not generated from a template.

- **Colors:** only black, white, and neutral greys.
  - Light theme: white `#FFFFFF` background, black `#000000` text, grey `#6B6B6B` secondary text, hairline dividers `#E5E5E5`.
  - Dark theme: black `#000000` background, white text, grey `#9A9A9A` secondary, dividers `#262626`.
  - The primary button is solid black on light theme and solid white on dark theme. No other accent colors anywhere. For urgent states (overdue, cancelled) use weight and strikethrough, not color. Courses are told apart by a short letter mark or a pattern (solid, striped, dotted, outlined), not by hue.
- **Typography:** Roboto only. A clear scale: 28 / 20 / 16 / 14 / 12. Weights 400, 500, 700. Sentence case everywhere. No all-caps labels.
- **Layout:**
  - Flat lists separated by thin dividers. Do not wrap every item in a rounded card with a shadow.
  - One small corner radius (8 px) for inputs and buttons, 16 px for the single highlighted "Next class" block.
  - The Today screen is a vertical timeline: start time on the left (end time in grey beneath), a thin vertical bar, then course name and room.
  - Bottom navigation with 5 tabs. The active tab has a soft grey pill behind its icon. Use simple line icons.
  - A square-rounded (16 px) floating add button, black on white theme.
- **Hero element:** the "Next class" block on Today. It is a solid black block (white in dark theme) showing the course, a large room number, start time, teacher, and a live countdown. This is the one bold thing on the screen. Keep everything else quiet.
- **Copy:** plain, specific, active voice. Examples: "Add class", "Cancel today only", "Room B-204". Empty states say what to do next ("No classes today. Add one in Timetable."). Errors say what went wrong and how to fix it, with no apologies.
- **Motion:** minimal. Only motion that answers a tap (sheet opening, checkbox, undo snackbar). Respect reduced motion.
- **Quality floor:** works from 360 px width, visible focus states, minimum 48 px touch targets, text contrast AA, respects system dark mode with a manual override (Auto / Light / Dark).
- **Splash screen:** plain white (or black in dark) with the app icon centered. No text animation.

## 4. App icon (create it yourself)

Create the app icon and splash assets yourself. Do not ask me for an image.

1. Design a simple, memorable black-and-white mark for "Planner". Idea: a bold lowercase "p" whose bowl is a small calendar-check, or a square calendar page with one corner folded and a check mark. Pick one and keep it geometric and readable at 48 px. Strictly black and white.
2. Write it as an SVG file in `assets/icon-foreground.svg` (transparent background, mark centered inside the 66% safe zone) and `assets/icon-background.svg` (solid white).
3. Generate all required files with `@capacitor/assets` (or a Node script using `sharp`): `assets/icon-only.png` (1024x1024), `assets/icon-foreground.png`, `assets/icon-background.png`, `assets/splash.png`, `assets/splash-dark.png`. Then run the tool so Android mipmaps (adaptive icon + round icon) are generated in `android/app/src/main/res`.
4. Also provide a monochrome notification icon (`ic_stat_planner`, white on transparent, 24 dp) and configure it as the small icon for local notifications.
5. Set the launcher label in `strings.xml` to "Planner".

## 5. Data model

- **Semester:** id, name, startDate, endDate, isActive, isArchived
- **Course:** id, semesterId, name, code, teacher, room, mark (letter or pattern), creditHours, grade
- **ClassSession:** id, courseId, dayOfWeek (0-6), startTime, endTime, room (can differ from the course default)
- **SessionOverride:** id, sessionId, date, status (normal / cancelled / changed), newRoom, newStartTime, newEndTime
- **Assignment:** id, courseId, title, notes, dueDate, priority (low / normal / high), done
- **Exam:** id, courseId, title, date, time, room, notes
- **Attendance:** id, sessionId, date, status (present / absent / late)
- **StudyLog:** id, courseId, date, minutes
- **Settings:** reminderLeadMinutes (default 15), attendanceLimit (default 75), alertDistance (500 / 1000 / 2000 m, default 2000), proximityEnabled, campusLat, campusLng, campusLink, silentReminderEnabled, theme, gradeScale

Everything is filtered by the active semester. Archiving a semester hides it but never deletes its data.

## 6. Screens and features

Bottom tabs: **Today, Timetable, Tasks, Exams, More**. "More" holds Attendance, Study timer, Grades, Semesters, Backup, Settings.

### 6.1 Today
- "Next class" hero block with live countdown, room, teacher. If none today, show the next class on the next day it occurs.
- Timeline of today's classes. Cancelled ones show struck through with "Cancelled". Changed ones show "Updated".
- Free-time gaps (30 minutes or more) between classes shown as a quiet line.
- "Due soon": assignments overdue, due today, and due this week grouped by day.

### 6.2 Timetable (full CRUD, because deans change schedules often)
- Day selector (Mon to Sun). Tap a class to edit room, time, day, or teacher in one sheet.
- Create, edit, delete, and duplicate any course and any class session.
- **One-day override:** for a single date, mark a class Cancelled or change its room or time without touching the weekly schedule.
- Confirm before delete, then show an undo snackbar for 5 seconds.
- Every create, edit, delete, or override cancels and reschedules the affected notifications automatically.

### 6.3 Tasks (assignments)
- Add, edit, delete, mark done. Fields: title, course, due date, priority, notes.
- Notifications: 1 day before at 6:00 PM and at 8:00 AM on the due date. Include course and title. Cancel them when marked done or deleted.
- Filter: All / Today / This week / Done.

### 6.4 Exams
- Full CRUD, sorted by date, live countdown (days and hours).
- Notifications: 7 days before, 1 day before, and 2 hours before. Include the room.

### 6.5 Class reminders
- For every class session, schedule a repeating weekly notification X minutes before start (default 15, options 5 / 10 / 15 / 30). Text: "{Course} starts at {time}. Room {room}".
- Respect one-day overrides: skip cancelled classes and use the changed room or time.
- Notification actions: "Open" and "Snooze 5 min".

### 6.6 Campus proximity alert
- Settings: "Campus location". A field to paste a Google Maps link, a "Use my current location" button, and manual latitude and longitude fields.
- Parse the coordinates from these link patterns: `@lat,lng`, `!3d{lat}!4d{lng}`, `q=lat,lng`, `ll=lat,lng`. If the link is a short link (maps.app.goo.gl) with no coordinates, explain clearly: open the link, copy the full URL, or use "Use my current location".
- Alert distance: 500 m, 1 km, or 2 km (default 2 km). Calculate distance with the Haversine formula.
- Watch location in the background with a foreground service and a persistent notification ("Campus watcher active"). Use a distance filter of about 100 m to save battery.
- When the user enters the alert radius for the first time that day, send ONE notification: "You're near campus. Today: {Course} at {time}, Room {room}" listing the next 1 to 3 classes (respect overrides and cancellations). Do not repeat that day. Do not send if no classes remain today.
- A toggle to turn this feature on and off, and a "Send test notification" button.
- Permissions: ask for foreground location first, then background location (`ACCESS_BACKGROUND_LOCATION`, Android 10+) after a clear explanation screen. Add all manifest entries and foreground service config.
- Add a note about battery optimization with a button that opens the battery settings, and mention that some phones (Xiaomi, Tecno, Infinix, Samsung) need "No restrictions" or "Autostart" for the app.

### 6.7 Attendance
- Mark Present / Absent / Late per class session per date.
- Per course: attendance percentage, with a warning (bold text and a warning icon, no color) when below the limit (default 75%, configurable).
- Optional notification after class ends: "Did you attend {Course}?" with actions Present / Absent.

### 6.8 Study timer (Pomodoro)
- Choose a course. Default 25 minutes focus, 5 minutes break, configurable. Notification at the end of each phase. Keep running when the screen is off (use scheduled notifications and a timestamp-based timer, not a JS interval alone).
- Save study minutes per course. Show a simple weekly bar chart in black and grey.

### 6.9 Grades and GPA
- Per course: credit hours and grade (score or letter). Configurable grading scale.
- Semester GPA and cumulative GPA across non-archived and archived semesters.
- "What grade do I need" estimator for a target GPA.

### 6.10 Class silent mode
- Optional toggle. During class times, send a reminder to put the phone on silent, or turn on Do Not Disturb automatically if the user has granted that permission. Explain the permission first.

### 6.11 Backup and restore
- Export all data to one JSON file through the share sheet. Import it back with validation (show what will be replaced, ask before importing).
- Weekly backup reminder notification (toggleable).

### 6.12 Semesters
- Create a semester, set the active one, archive old ones without deleting data, and unarchive.

### 6.13 Settings
- Theme (Auto / Light / Dark), reminder lead time, attendance limit, grade scale, campus and proximity settings, notification permission status with a fix button, battery note, backup, about ("Planner 1.0.0, by Ormael").

## 7. Notifications engine rules

- One `scheduler` module owns all notification scheduling. Screens never call the plugin directly.
- After any data change, call `rescheduleAll()` for the affected items. Use stable notification ids derived from item type and id so they can be cancelled.
- On Android 13+, request `POST_NOTIFICATIONS`. For exact timing, request the exact alarm permission and fall back gracefully if denied.
- Reschedule everything after a device reboot and after the app updates.
- Create separate notification channels: Classes, Assignments, Exams, Campus, Study.

## 8. Quality requirements

- No crashes on empty data. Every list has an empty state.
- Validate forms (end time after start time, due date present).
- All times stored in local time. Handle week start on Monday. Handle daylight saving correctly even though it rarely applies.
- Keep the code readable: small components, comments only where the logic is not obvious.
- Include a short `README.md` with setup, build, and permission notes.

## 9. Build phases

1. **Foundation:** project setup, theme, navigation, db module, seed demo data behind a "Load demo data" button in Settings.
2. **Core:** Timetable CRUD with overrides, Today screen, Tasks, Exams.
3. **Notifications:** scheduler, class, assignment and exam reminders, permissions flow.
4. **Campus alert:** link parsing, background location, proximity notification, battery note.
5. **Extras:** Attendance, Study timer, Grades, Silent mode, Semesters, Backup.
6. **Icon and branding:** create icon and splash assets as described in section 4, set the app name "Planner" and package id `com.ormael.planner`.
7. **Release:** give the exact commands to run `npm install`, `npm run build`, `npx cap add android`, `npx cap sync`, generate assets, and build both a debug APK and a signed release APK (include how to create the keystore with `keytool`, the `signingConfigs` block for `build.gradle`, and where the final APK is saved). Remind me to back up the keystore file and password.
