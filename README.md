<div align="center">
  <img src="assets/github-banner.png" alt="Planner — College Schedule, Campus Proximity & Study Reader" width="100%" />

  <h1>Planner</h1>
  <p>
    <strong>A minimalist, high-precision Android &amp; Web college planner built with React, Vite, Tailwind CSS, and Capacitor.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Android%20%7C%20Web-000000?style=flat-square" alt="Platform" />
    <img src="https://img.shields.io/badge/React-19-000000?style=flat-square" alt="React 19" />
    <img src="https://img.shields.io/badge/Capacitor-8-000000?style=flat-square" alt="Capacitor 8" />
    <img src="https://img.shields.io/badge/License-MIT-000000?style=flat-square" alt="MIT License" />
  </p>
</div>

---

<div align="center">
  <img src="assets/github-features.png" alt="Planner Key Features: Voice Schedule, Smart Campus Mute, Study Reader" width="100%" />
</div>

## Highlights

- **Today Timeline & Voice Briefing:**
  - Live "Next class" hero card with countdown, room number, instructor, and class progress bar.
  - One-tap **Speak** button in the Today header to hear your classes, room numbers, due tasks, and upcoming exams out loud.
  - Gap indicators for free blocks (30+ minutes) and quick attendance toggles.
- **Course Materials & Document Reader (`PDF`, `DOCX`, `PPTX`):**
  - Built-in reader with Light Paper, Warm Sepia, and OLED Night themes, zoom/pan, rotation, reading lock, bookmarks, and per-page study notes.
  - **Read Aloud (Text-to-Speech):** Extracts and reads the actual page/slide/document text content aloud, with adjustable playback speed (`0.75x` – `2.0x`) and hands-free **Auto-advance to next page**.
- **Campus Proximity & AirPods-Safe Silent Mode (Android):**
  - Set your campus coordinates via Google Maps link (`@lat,lng`, `!3d!4d`, `q=`, `ll=`) or current GPS location.
  - Customizable proximity radius in meters (default `150 m`, presets `50 m` – `500 m` or any custom meter value).
  - **Voice Arrival Briefing:** Automatically announces your class schedule and room numbers when you arrive on campus.
  - **Headset-Aware Muting:** Silences the phone ringer, notifications, and speaker on campus while keeping AirPods / Bluetooth / wired earphones unmuted (`AudioHelper` + `AudioDeviceCallback`).
  - Persistent Android foreground service (`BackgroundLocationService`) with periodic polling, `WakeLock`, and `BootReceiver` auto-resume after reboot.
- **Timetable, Tasks, Exams, Attendance, Study Timer & GPA:**
  - Weekly timetable with one-day overrides, overlap detection, and `.ics` iCalendar export.
  - Priority tasks and exam countdowns with scheduled local notifications.
  - Attendance tracking with configurable warning threshold (default `75%`).
  - Pomodoro study timer with weekly focus stats and GPA / target-grade estimator.
  - Local-first storage (`@capacitor/preferences` & IndexedDB) with JSON backup & restore.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS 4, Lucide Icons |
| Document Parsing | `pdfjs-dist`, `jszip` (custom `DOCX` & `PPTX` parsers) |
| Native Bridge | Capacitor 8 (`@capacitor/filesystem`, `@capacitor/local-notifications`, `@capacitor/preferences`, `@capacitor/share`) |
| Android Native | Custom `SilentModePlugin`, `BackgroundLocationService`, `AudioHelper`, `BootReceiver` |

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**
- **Java JDK 21** & **Android SDK** (for building the Android APK)

### 1. Install & Run Locally (Web)
```bash
npm install
npm run dev
```

### 2. Build Web Bundle
```bash
npm run build
```

### 3. Build Android APK
```bash
npx cap sync android
cd android
./gradlew assembleDebug
```
*(On Windows PowerShell: `.\gradlew.bat assembleDebug`)*

The debug APK will be output to `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Signed Release Build

1. Generate a keystore (keep it private and **never** commit it):
   ```bash
   keytool -genkey -v -keystore release.keystore -alias planner-key -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Provide your keystore credentials locally in `android/gradle.properties` (or via environment variables) before running:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
   Output: `android/app/build/outputs/apk/release/app-release.apk`

---

## Project Structure

```text
Planner/
├── android/app/src/main/java/com/ormael/planner/
│   ├── AudioHelper.java               # Earphone/AirPods-aware muting & volume restore
│   ├── BackgroundLocationService.java # Persistent campus geofence & TTS briefing service
│   ├── BootReceiver.java              # Restarts campus monitor after device reboot
│   ├── MainActivity.java              # Registers SilentModePlugin
│   └── SilentModePlugin.java          # Native TTS, DND/silent mode & permission bridge
├── src/
│   ├── components/                    # DocumentReader, Modal, SearchBar, BottomNav, etc.
│   ├── lib/                           # db, geo, silentMode, notifications, docx/pptx parsers
│   ├── screens/                       # Today, Timetable, Materials, Tasks, Exams, More
│   └── store/                         # App state & actions
└── assets/                            # Branding & README visuals
```

---

## License

Licensed under the [MIT License](LICENSE).
