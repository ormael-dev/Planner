import { registerPlugin, Capacitor } from '@capacitor/core';

// Native SilentMode Capacitor plugin proxy
const NativeSilentMode = registerPlugin('SilentMode');

let isWebSilent = false;
let isWebBgRunning = false;

// Audio synthesis for web/in-app alert chime
export function playAlertChime() {
  try {
    if (Capacitor.isNativePlatform()) {
      NativeSilentMode.playNotificationSound().catch(() => {});
      return;
    }

    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Two-tone bell chord
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now); // A5
    osc1.frequency.exponentialRampToValueAtTime(1320, now + 0.15); // E6

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(440, now); // A4
    osc2.frequency.exponentialRampToValueAtTime(880, now + 0.2);

    gainNode.gain.setValueAtTime(0.3, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.55);
    osc2.stop(now + 0.55);
  } catch (e) {
    console.warn('Audio chime playback failed:', e);
  }
}

export const silentModeService = {
  async setSilentMode(enabled = true, mode = 'silent', options = {}) {
    const mutePhoneOnlyWithHeadset = options.mutePhoneOnlyWithHeadset !== false;
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.setSilentMode({
          enabled,
          mode,
          mutePhoneOnlyWithHeadset
        });
      } catch (err) {
        console.warn('Native setSilentMode error:', err);
        return { success: false, error: err.message };
      }
    }
    isWebSilent = enabled;
    return { success: true, silent: enabled, isWeb: true };
  },

  async isHeadsetConnected() {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeSilentMode.isHeadsetConnected();
        return !!res.connected;
      } catch {
        return false;
      }
    }
    return false;
  },

  async isSilentModeActive() {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeSilentMode.isSilentModeActive();
        return res.silent;
      } catch {
        return false;
      }
    }
    return isWebSilent;
  },

  async checkDndPermission() {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeSilentMode.checkDndPermission();
        return !!res.granted;
      } catch {
        return true;
      }
    }
    return true;
  },

  async requestDndPermission() {
    if (Capacitor.isNativePlatform()) {
      try {
        await NativeSilentMode.requestDndPermission();
      } catch (e) {
        console.warn('requestDndPermission error:', e);
      }
    }
  },

  async startBackgroundLocationService(config = {}) {
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.startBackgroundLocationService({
          campusLat: config.campusLat || 0,
          campusLng: config.campusLng || 0,
          alertDistance: config.alertDistance || 150,
          silentReminderEnabled: config.silentReminderEnabled !== false,
          campusVoiceEnabled: config.campusVoiceEnabled !== false,
          mutePhoneOnlyWithHeadset: config.mutePhoneOnlyWithHeadset !== false,
          todayScheduleSummary: config.todayScheduleSummary || ''
        });
      } catch (e) {
        console.warn('Failed to start native background service:', e);
        return { running: false, error: e.message };
      }
    }
    isWebBgRunning = true;
    return { running: true, isWeb: true };
  },

  async stopBackgroundLocationService() {
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.stopBackgroundLocationService();
      } catch (e) {
        console.warn('Failed to stop native background service:', e);
        return { running: false, error: e.message };
      }
    }
    isWebBgRunning = false;
    return { running: false, isWeb: true };
  },

  async isBackgroundServiceRunning() {
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await NativeSilentMode.isBackgroundServiceRunning();
        return !!res.running;
      } catch {
        return false;
      }
    }
    return isWebBgRunning;
  },

  async checkBackgroundLocationPermission() {
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.checkBackgroundLocationPermission();
      } catch {
        return { fine: true, background: true, notifications: true, allGranted: true };
      }
    }
    return { fine: true, background: true, notifications: true, allGranted: true };
  },

  async requestBackgroundLocationPermission() {
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.requestBackgroundLocationPermission();
      } catch (e) {
        console.warn('Background location permission request failed:', e);
      }
    }
    return { requested: 'none' };
  },

  async requestIgnoreBatteryOptimizations() {
    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.requestIgnoreBatteryOptimizations();
      } catch (e) {
        console.warn('Battery optimization request failed:', e);
      }
    }
  },

  async speakText(text, options = {}) {
    const rate = typeof options.rate === 'number' ? options.rate : 1.0;
    const onEnd = typeof options.onEnd === 'function' ? options.onEnd : null;

    if (Capacitor.isNativePlatform()) {
      try {
        return await NativeSilentMode.speakText({ text, rate });
      } catch (e) {
        console.warn('Native speakText failed, falling back:', e);
      }
    }

    // Web SpeechSynthesis fallback
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      utterance.pitch = 1.0;
      if (onEnd) {
        utterance.onend = () => onEnd();
        utterance.onerror = () => onEnd();
      }
      window.speechSynthesis.speak(utterance);
      return { speaking: true };
    }
    return { speaking: false };
  },

  addTtsFinishedListener(callback) {
    if (Capacitor.isNativePlatform() && typeof NativeSilentMode.addListener === 'function') {
      const handlePromise = NativeSilentMode.addListener('ttsFinished', callback);
      return () => {
        Promise.resolve(handlePromise)
          .then((h) => h && h.remove && h.remove())
          .catch(() => {});
      };
    }
    return () => {};
  },

  async stopSpeaking() {
    if (Capacitor.isNativePlatform()) {
      try {
        await NativeSilentMode.stopSpeaking();
      } catch (e) {
        console.warn('Native stopSpeaking error:', e);
      }
    }

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    return { speaking: false };
  },

  playAlertChime
};
