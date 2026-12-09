import { calculateHaversineDistance } from './dates.js';
import { silentModeService } from './silentMode.js';
import { scheduler } from './notifications.js';

export function parseGoogleMapsLink(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();

  // Check if it's a short link
  if (trimmed.includes('maps.app.goo.gl') || trimmed.includes('goo.gl/maps')) {
    return {
      success: false,
      isShortLink: true,
      error: 'Shortened links (maps.app.goo.gl) redirect dynamically. Open the link in a browser, copy the full URL, or use "Use my current location".'
    };
  }

  // 1. @lat,lng pattern (e.g. https://www.google.com/maps/@37.774921,-122.419416,15z)
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return {
      success: true,
      lat: parseFloat(atMatch[1]),
      lng: parseFloat(atMatch[2])
    };
  }

  // 2. !3d{lat}!4d{lng} pattern (Google Maps place URLs)
  const placeMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (placeMatch) {
    return {
      success: true,
      lat: parseFloat(placeMatch[1]),
      lng: parseFloat(placeMatch[2])
    };
  }

  // 3. q=lat,lng or ll=lat,lng or loc:lat,lng
  const queryMatch = trimmed.match(/(?:[?&](?:q|ll)=|loc:)(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (queryMatch) {
    return {
      success: true,
      lat: parseFloat(queryMatch[1]),
      lng: parseFloat(queryMatch[2])
    };
  }

  // 4. Raw "lat, lng" string
  const rawMatch = trimmed.match(/^(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)$/);
  if (rawMatch) {
    return {
      success: true,
      lat: parseFloat(rawMatch[1]),
      lng: parseFloat(rawMatch[2])
    };
  }

  return {
    success: false,
    error: 'Could not extract coordinates. Please enter latitude and longitude manually or click "Use my current location".'
  };
}

export async function getCurrentDeviceLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: parseFloat(pos.coords.latitude.toFixed(6)),
          lng: parseFloat(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy
        });
      },
      (err) => {
        reject(new Error(err.message || 'Location permission denied.'));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

export function checkProximity({ currentLat, currentLng, campusLat, campusLng, alertDistanceMeters = 150 }) {
  if (
    typeof currentLat !== 'number' ||
    typeof currentLng !== 'number' ||
    !campusLat ||
    !campusLng
  ) {
    return { isNear: false, distance: null };
  }

  const distance = calculateHaversineDistance(currentLat, currentLng, campusLat, campusLng);
  return {
    isNear: distance <= alertDistanceMeters,
    distance
  };
}

export function formatCampusVoiceBriefing(classesList = [], extras = {}) {
  const parts = ['You have arrived on campus.'];

  if (Array.isArray(classesList) && classesList.length > 0) {
    const sorted = [...classesList].sort((a, b) =>
      String(a.startTime || '').localeCompare(String(b.startTime || ''))
    );
    parts.push(
      `You have ${sorted.length} ${sorted.length === 1 ? 'class' : 'classes'} today.`
    );

    sorted.slice(0, 4).forEach((c, idx) => {
      const prefix = idx === 0 ? 'First:' : idx === 1 ? 'Next:' : 'Then:';
      const roomStr =
        c.room && String(c.room).trim() !== '' && String(c.room).trim().toUpperCase() !== 'TBA'
          ? ` in Room ${String(c.room).trim()}`
          : '';
      const timeStr = c.startTime ? ` at ${c.startTime}` : '';
      const typeStr = c.type ? ` (${c.type})` : '';
      parts.push(`${prefix} ${c.courseName || 'Class'}${typeStr}${timeStr}${roomStr}.`);
    });
  } else {
    parts.push('You have no classes scheduled for today.');
  }

  if (extras.tasksDueToday > 0) {
    parts.push(
      `You also have ${extras.tasksDueToday} ${
        extras.tasksDueToday === 1 ? 'task' : 'tasks'
      } due today.`
    );
  }
  if (extras.examsSoon > 0) {
    parts.push(
      `Reminder: ${extras.examsSoon} upcoming ${
        extras.examsSoon === 1 ? 'exam' : 'exams'
      } soon.`
    );
  }

  return parts.join(' ');
}

// Global Campus Proximity and Auto Silent Mode Engine
class CampusTracker {
  constructor() {
    this.watchId = null;
    this.pollInterval = null;
    this.isInside = false;
    this.currentDistance = null;
    this.lastNotifiedDate = null;
    this.listeners = new Set();
    this.activeSettings = null;
    this.todayClassesGetter = null;
    this.extrasGetter = null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener({
      isInside: this.isInside,
      currentDistance: this.currentDistance,
      lastNotifiedDate: this.lastNotifiedDate
    });
    return () => this.listeners.delete(listener);
  }

  notifyListeners() {
    for (const listener of this.listeners) {
      try {
        listener({
          isInside: this.isInside,
          currentDistance: this.currentDistance,
          lastNotifiedDate: this.lastNotifiedDate
        });
      } catch (e) {
        console.error('Proximity listener error:', e);
      }
    }
  }

  start({ settings, getTodayClasses, getExtras, onStatusChange }) {
    this.activeSettings = settings;
    this.todayClassesGetter = getTodayClasses;
    this.extrasGetter = getExtras;
    if (onStatusChange) this.subscribe(onStatusChange);

    this.stop(false); // Clear JS watchers without killing native service

    if (!settings?.proximityEnabled || !settings?.campusLat || !settings?.campusLng) {
      silentModeService.stopBackgroundLocationService();
      return;
    }

    if (!navigator.geolocation) {
      console.warn('Geolocation not supported on device');
      return;
    }

    // Immediate check
    this.checkLocation();

    const initialClasses = this.todayClassesGetter ? this.todayClassesGetter() : [];
    const initialExtras = this.extrasGetter ? this.extrasGetter() : {};
    const todayScheduleSummary = formatCampusVoiceBriefing(initialClasses, initialExtras);

    // Start Native Android Background Service so it never shuts down when locked or backgrounded
    silentModeService.startBackgroundLocationService({
      campusLat: settings.campusLat,
      campusLng: settings.campusLng,
      alertDistance: settings.alertDistance || 150,
      silentReminderEnabled: settings.silentReminderEnabled !== false,
      campusVoiceEnabled: settings.campusVoiceEnabled !== false,
      mutePhoneOnlyWithHeadset: settings.mutePhoneOnlyWithHeadset !== false,
      todayScheduleSummary
    });

    // 1. High-accuracy Position Watcher
    try {
      this.watchId = navigator.geolocation.watchPosition(
        (pos) => this.processCoords(pos.coords.latitude, pos.coords.longitude),
        (err) => console.warn('Geolocation watch error:', err.message),
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 25000 }
      );
    } catch (e) {
      console.warn('Failed to start watchPosition:', e);
    }

    // 2. Periodic background fallback (every 45s)
    this.pollInterval = setInterval(() => {
      this.checkLocation();
    }, 45000);
  }

  async checkLocation() {
    try {
      const pos = await getCurrentDeviceLocation();
      this.processCoords(pos.lat, pos.lng);
    } catch {
      // Ignore background transient errors
    }
  }

  async processCoords(lat, lng) {
    if (!this.activeSettings?.campusLat || !this.activeSettings?.campusLng) return;

    const threshold = this.activeSettings.alertDistance || 150;
    const { isNear, distance } = checkProximity({
      currentLat: lat,
      currentLng: lng,
      campusLat: this.activeSettings.campusLat,
      campusLng: this.activeSettings.campusLng,
      alertDistanceMeters: threshold
    });

    this.currentDistance = distance;
    const wasInside = this.isInside;
    this.isInside = isNear;
    this.notifyListeners();

    const todayStr = new Date().toISOString().slice(0, 10);

    // Transition: Just arrived near campus
    if (isNear && !wasInside) {
      console.log(`[CampusTracker] Arrived on campus (${distance}m). Engaging alert and silent mode.`);

      const classes = this.todayClassesGetter ? this.todayClassesGetter() : [];
      const extras = this.extrasGetter ? this.extrasGetter() : {};

      // 1. Send alert notification with sound + voice briefing (if not already sent today)
      if (this.lastNotifiedDate !== todayStr) {
        this.lastNotifiedDate = todayStr;
        await scheduler.sendCampusAlert(classes);
        if (this.activeSettings.campusVoiceEnabled !== false) {
          const briefing = formatCampusVoiceBriefing(classes, extras);
          await silentModeService.speakText(briefing);
        }
      }

      // 2. Automatic phone silent mode during campus stay (respects AirPods/earphones)
      if (this.activeSettings.silentReminderEnabled) {
        await silentModeService.setSilentMode(true, 'silent', {
          mutePhoneOnlyWithHeadset: this.activeSettings.mutePhoneOnlyWithHeadset !== false
        });
      }
    } else if (!isNear && wasInside) {
      // Transition: Left campus
      console.log(`[CampusTracker] Left campus (${distance}m). Restoring ringer mode.`);
      if (this.activeSettings.silentReminderEnabled) {
        await silentModeService.setSilentMode(false);
      }
    }
  }

  stop(stopNativeService = false) {
    if (stopNativeService) {
      silentModeService.stopBackgroundLocationService();
    }
    if (this.watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }
}

export const campusTracker = new CampusTracker();
