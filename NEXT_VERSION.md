# Planner — Next Version Feature Roadmap & Specifications (v1.1 / v2.0)

**App:** Planner (by Ormael)  
**Package:** `com.ormael.planner`  
**Target Milestone:** Version 1.1 / 2.0  
**Design Philosophy:** Strict high-contrast black & white `#000000` / `#FFFFFF` / `#6B6B6B`, distraction-free, privacy-first, 100% offline-capable.

---

## Table of Contents
1. [Lecture Materials & Reader 2.0](#1-lecture-materials--reader-20)
2. [Campus Automation & Smart Sensors](#2-campus-automation--smart-sensors)
3. [Android Native Widgets & Quick Controls](#3-android-native-widgets--quick-controls)
4. [Timetable & Schedule Intelligence](#4-timetable--schedule-intelligence)
5. [Academic Performance, Grades & Attendance Analytics](#5-academic-performance-grades--attendance-analytics)
6. [Peer Collaboration & Classmate Sharing](#6-peer-collaboration--classmate-sharing)
7. [Implementation Milestones & Phasing](#7-implementation-milestones--phasing)

---

## 1. Lecture Materials & Reader 2.0

Building on the v1.0 PDF and PPT/PPTX reader, Version 1.1 transforms the reader into a complete lecture companion:

### 1.1. In-Place Pen & Highlighter Annotations
- **Stylus & Finger Drawing**: A transparent vector annotation layer on top of PDF pages and PowerPoint slides.
- **Tools**:
  - Highlighter (yellow, green, cyan semi-transparent brush).
  - Pen (fine-tip black/white ink for margin notes).
  - Eraser with stroke-erase and area-erase modes.
  - Undo / Redo history stack.
- **Storage**: Vector strokes stored in IndexedDB alongside the document metadata so original files are never altered destructively.

### 1.2. Time-Stamped Audio Lecture Recorder
- **Audio Snippets Attached to Slides**: Tap a microphone button while viewing a slide to record the professor's live explanation.
- **Playback Sync**: When re-reading slide 12, an audio pill appears: *"Lecture Audio (02:15)"*. Tap to listen directly while viewing that slide.
- **Compressed Audio Storage**: Uses Web MediaRecorder API (`audio/webm;codecs=opus` or `.m4a`) to minimize file size.

### 1.3. Whiteboard Camera Scanner (OCR)
- **Classroom Snapshot**: Take a photo of the classroom blackboard, whiteboard, or paper handouts directly inside a course folder.
- **Image Filters**: Auto-perspective skew correction, high-contrast black & white enhancement (makes chalk/marker text legible and removes glare).
- **OCR Text Extraction**: Extract key text and formulas to copy directly into study notes.

### 1.4. Spaced Repetition Flashcard Generator
- **Instant Flashcards**: Create flashcards directly from slide bullet points or notes.
- **Leitner 5-Box System**: Review cards with spaced intervals (1 day, 3 days, 1 week, 2 weeks, 1 month) to prepare for midterm and final exams.

---

## 2. Campus Automation & Smart Sensors

### 2.1. College Wi-Fi Trigger (Indoor GPS Fallback)
- **The Challenge**: Thick university concrete walls often weaken GPS signals indoors.
- **Solution**: Auto-trigger silent mode when the device connects to the campus Wi-Fi network (e.g., `University_Student_WiFi` or `Campus-EDUROAM`).
- **Seamless Handoff**: If Wi-Fi connects, silent mode engages instantly without waiting for GPS location lock.

### 2.2. Multi-Zone Campus Geofencing
- **Main Lecture Hall / Campus Perimeter**: Triggers schedule notification with today's classes and mutes phone.
- **University Library Zone**: Triggers Do-Not-Disturb and offers a one-tap shortcut: *"Start 25m Focus Session"*.
- **Hostel / Dorm Zone**: Automatically restores phone to normal sound mode upon arrival.

### 2.3. Smart Auto-Silence During Class Hours
- Even if outside campus (e.g. online class or study hall), if a scheduled class is active, the app can optionally enforce silent mode based strictly on the timetable clock.

---

## 3. Android Native Widgets & Quick Controls

### 3.1. "Next Class" Glance Widget (Home Screen)
- **Compact 2x1 Widget**:
  - Displays: Course Name, Room Number, Countdown (e.g. `Starts in 25m`), Teacher name.
  - Tap widget to open timetable directly to that session.
- **Medium 4x2 Daily Timeline Widget**:
  - Shows today's full schedule with checkmarks for attended classes and free time gap badges.

### 3.2. "Tasks Due" Check-Off Widget
- Scrollable list of pending assignments sorted by due date and priority.
- One-tap checkbox to mark assignments done right from the Android home screen.

### 3.3. Actionable Notification Controls
- Class notifications include interactive quick action buttons:
  - `[Mark Present]` — logs attendance without launching app.
  - `[View Slides]` — launches Document Reader directly to that course's latest PDF/PPT.
  - `[Snooze 5m]`.

---

## 4. Timetable & Schedule Intelligence

### 4.1. Bi-Weekly / Alternating Schedules (Week A / Week B)
- Support for university bi-weekly schedules (Odd / Even weeks, or Week 1 / Week 2).
- Sessions can be flagged: `Every Week`, `Week A Only`, `Week B Only`.
- Auto-detects current week parity from semester start date.

### 4.2. Teacher Absence & Class Rescheduling Helper
- One-tap override presets:
  - *"Class moved to Room X"*
  - *"Class postponed by 30 mins"*
  - *"Teacher absent / Class cancelled today"*
- Automatically adjusts upcoming notification alarms and recalculates free time gaps.

### 4.3. Exam Conflict & Overlap Warning
- Detects if an exam time conflicts with another scheduled session or exam and highlights the collision with high-contrast warning badges.

---

## 5. Academic Performance, Grades & Attendance Analytics

### 5.1. Weighted Grading & Final Exam Target Simulator
- **Syllabus Grading Weights**:
  - Quizzes: 15%
  - Homework / Labs: 25%
  - Midterm Exam: 25%
  - Final Exam: 35%
- **"What Do I Need on the Final?" Calculator**:
  - Enter current homework and midterm scores.
  - Select desired final grade (e.g., A = 90%, B+ = 85%).
  - App computes the exact minimum score required on the final exam.

### 5.2. Attendance Danger Predictor & Safe Skip Calculator
- Calculates how many classes a student can safely miss while remaining above the mandatory threshold (e.g., 75% or 80%).
- Real-time warnings:
  - *"Safe to skip: 2 more classes"*
  - *"DANGER: Below 75%. You must attend the next 3 sessions to recover compliance."*

### 5.3. Semester GPA Transcript Export
- Clean, printable black-and-white PDF transcript summary with:
  - Semester breakdown, credit hours, grade point averages (GPA), cumulative GPA (CGPA), and total credits earned.

---

## 6. Peer Collaboration & Classmate Sharing

### 6.1. One-Scan QR Code Timetable Share
- **Zero Internet / Offline Sharing**:
  - Student A taps *"Share Timetable via QR"*.
  - Student B scans the QR code using Planner's camera scanner.
  - The entire semester schedule, courses, session times, and room numbers are imported in 1 second.

### 6.2. Mutual Free Time Gap Finder
- Overlay schedules with a study partner or group project member to find matching free hours between classes for study sessions and lunch.

---

## 7. Implementation Milestones & Phasing

| Phase | Target Features | Complexity |
|---|---|---|
| **v1.1** | • Campus Wi-Fi Trigger for Silent Mode<br>• Slide Highlighting & Vector Pen Notes<br>• Bi-Weekly (Week A/B) Timetable Support<br>• Weighted Grade & Final Exam Simulator | Medium |
| **v1.2** | • Android Home Screen "Next Class" Widget<br>• Attendance Safe Skip / Danger Predictor<br>• Audio Notes attached to Slides<br>• QR Code Timetable Sharing | Medium–High |
| **v2.0** | • Whiteboard Camera Scanner (Perspective & Contrast)<br>• Spaced Repetition Study Flashcards<br>• Multi-Zone Geofencing (Library / Dorm / Halls)<br>• Peer Free Time Gap Finder | High |

---

*Authored for the Planner open development repository. Maintained by Ormael.*

