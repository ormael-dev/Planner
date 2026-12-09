package com.ormael.planner;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SilentMode")
public class SilentModePlugin extends Plugin {

    private TextToSpeech ttsInstance = null;
    private boolean ttsInitialized = false;
    private String pendingSpeechText = null;
    private float pendingSpeechRate = 1.0f;

    @Override
    public void load() {
        super.load();
        initTTS();
    }

    private void initTTS() {
        if (ttsInstance == null) {
            ttsInstance = new TextToSpeech(getContext(), status -> {
                if (status == TextToSpeech.SUCCESS && ttsInstance != null) {
                    ttsInstance.setLanguage(Locale.US);
                    ttsInstance.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {}

                        @Override
                        public void onDone(String utteranceId) {
                            if ("PlannerTTS_end".equals(utteranceId)) {
                                notifyListeners("ttsFinished", new JSObject());
                            }
                        }

                        @Override
                        public void onError(String utteranceId) {
                            if ("PlannerTTS_end".equals(utteranceId)) {
                                notifyListeners("ttsFinished", new JSObject());
                            }
                        }
                    });
                    ttsInitialized = true;
                    if (pendingSpeechText != null) {
                        String txt = pendingSpeechText;
                        float rt = pendingSpeechRate;
                        pendingSpeechText = null;
                        speakChunked(txt, rt);
                    }
                }
            });
        }
    }

    private void speakChunked(String text, float rate) {
        if (ttsInstance == null || text == null || text.trim().isEmpty()) return;
        ttsInstance.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));

        List<String> chunks = new ArrayList<>();
        int maxLen = 3500;
        String remaining = text.trim();
        while (remaining.length() > maxLen) {
            int splitIdx = remaining.lastIndexOf('.', maxLen);
            if (splitIdx < maxLen / 2) splitIdx = remaining.lastIndexOf(' ', maxLen);
            if (splitIdx <= 0) splitIdx = maxLen;
            chunks.add(remaining.substring(0, splitIdx + 1).trim());
            remaining = remaining.substring(splitIdx + 1).trim();
        }
        if (!remaining.isEmpty()) {
            chunks.add(remaining);
        }

        for (int i = 0; i < chunks.size(); i++) {
            int queueMode = (i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
            String utteranceId = (i == chunks.size() - 1) ? "PlannerTTS_end" : "PlannerTTS_" + i;
            ttsInstance.speak(chunks.get(i), queueMode, null, utteranceId);
        }
    }

    @PluginMethod
    public void speakText(PluginCall call) {
        String text = call.getString("text", "");
        Float rate = call.getFloat("rate", 1.0f);
        if (text == null || text.trim().isEmpty()) {
            call.reject("No text provided");
            return;
        }

        Context context = getContext();

        // Ensure STREAM_MUSIC is audible when user requests Read Aloud
        try {
            AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (audioManager != null) {
                audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                int curVol = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (curVol == 0) {
                    int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, maxVol / 2), 0);
                }
            }
        } catch (Exception ex) {}

        if (ttsInstance == null) {
            pendingSpeechText = text;
            pendingSpeechRate = rate != null ? rate : 1.0f;
            initTTS();
        } else if (!ttsInitialized) {
            pendingSpeechText = text;
            pendingSpeechRate = rate != null ? rate : 1.0f;
        } else {
            speakChunked(text, rate != null ? rate : 1.0f);
        }

        JSObject ret = new JSObject();
        ret.put("speaking", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        pendingSpeechText = null;
        if (ttsInstance != null) {
            ttsInstance.stop();
        }
        JSObject ret = new JSObject();
        ret.put("speaking", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void isHeadsetConnected(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("connected", AudioHelper.isExternalAudioConnected(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void setSilentMode(PluginCall call) {
        Boolean enable = call.getBoolean("enabled", true);
        String preferredMode = call.getString("mode", "silent");
        Boolean mutePhoneOnlyWithHeadset = call.getBoolean("mutePhoneOnlyWithHeadset", true);
        Context context = getContext();
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);

        try {
            if (audioManager == null) {
                call.reject("Audio service not available");
                return;
            }

            boolean dndGranted = AudioHelper.applySilentMode(
                    context,
                    Boolean.TRUE.equals(enable),
                    preferredMode,
                    Boolean.TRUE.equals(mutePhoneOnlyWithHeadset)
            );

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("silent", enable);
            ret.put("dndGranted", dndGranted);
            ret.put("headsetConnected", AudioHelper.isExternalAudioConnected(context));
            ret.put("ringerMode", audioManager.getRingerMode());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to change ringer mode: " + e.getMessage());
        }
    }

    @PluginMethod
    public void isSilentModeActive(PluginCall call) {
        Context context = getContext();
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        NotificationManager notifManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);

        int mode = audioManager != null ? audioManager.getRingerMode() : AudioManager.RINGER_MODE_NORMAL;
        boolean isSilent = mode == AudioManager.RINGER_MODE_SILENT || mode == AudioManager.RINGER_MODE_VIBRATE;

        boolean dndGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && notifManager != null) {
            dndGranted = notifManager.isNotificationPolicyAccessGranted();
        }

        JSObject ret = new JSObject();
        ret.put("silent", isSilent);
        ret.put("ringerMode", mode);
        ret.put("dndGranted", dndGranted);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkDndPermission(PluginCall call) {
        Context context = getContext();
        NotificationManager notifManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && notifManager != null) {
            granted = notifManager.isNotificationPolicyAccessGranted();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestDndPermission(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                call.resolve();
                return;
            } catch (Exception e) {
                // Ignore and reject below
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void playNotificationSound(PluginCall call) {
        Context context = getContext();
        try {
            Uri notificationUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            Ringtone ringtone = RingtoneManager.getRingtone(context, notificationUri);
            if (ringtone != null) {
                ringtone.play();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not play sound: " + e.getMessage());
        }
    }

    // ================= BACKGROUND LOCATION SERVICE CONTROLS =================

    @PluginMethod
    public void startBackgroundLocationService(PluginCall call) {
        Context context = getContext();
        Double lat = call.getDouble("campusLat", 0.0);
        Double lng = call.getDouble("campusLng", 0.0);
        Float distance = call.getFloat("alertDistance", 150f);
        Boolean silent = call.getBoolean("silentReminderEnabled", true);
        Boolean voiceEnabled = call.getBoolean("campusVoiceEnabled", true);
        Boolean mutePhoneOnlyWithHeadset = call.getBoolean("mutePhoneOnlyWithHeadset", true);
        String todayScheduleSummary = call.getString("todayScheduleSummary", "");

        try {
            Intent intent = new Intent(context, BackgroundLocationService.class);
            intent.putExtra("campusLat", lat);
            intent.putExtra("campusLng", lng);
            intent.putExtra("alertDistance", distance);
            intent.putExtra("silentReminderEnabled", silent);
            intent.putExtra("campusVoiceEnabled", voiceEnabled);
            intent.putExtra("mutePhoneOnlyWithHeadset", mutePhoneOnlyWithHeadset);
            intent.putExtra("todayScheduleSummary", todayScheduleSummary);

            ContextCompat.startForegroundService(context, intent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("running", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to start background location service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopBackgroundLocationService(PluginCall call) {
        Context context = getContext();
        try {
            context.getSharedPreferences("planner_bg_prefs", Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean("serviceEnabled", false)
                    .apply();

            Intent intent = new Intent(context, BackgroundLocationService.class);
            context.stopService(intent);

            JSObject ret = new JSObject();
            ret.put("stopped", true);
            ret.put("running", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to stop background location service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void checkBackgroundLocationPermission(PluginCall call) {
        Context context = getContext();
        boolean fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean background = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            background = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
        }
        boolean notifications = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifications = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        JSObject ret = new JSObject();
        ret.put("fine", fine);
        ret.put("background", background);
        ret.put("notifications", notifications);
        ret.put("allGranted", fine && background && notifications);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestBackgroundLocationPermission(PluginCall call) {
        Context context = getContext();
        try {
            boolean fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (!fine && getActivity() != null) {
                getActivity().requestPermissions(new String[]{
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                }, 4011);
                JSObject ret = new JSObject();
                ret.put("requested", "fine");
                call.resolve(ret);
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                boolean bg = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                        == PackageManager.PERMISSION_GRANTED;
                if (!bg) {
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + context.getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                    JSObject ret = new JSObject();
                    ret.put("requested", "settings");
                    call.resolve(ret);
                    return;
                }
            }
            JSObject ret = new JSObject();
            ret.put("requested", "none");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Permission request failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void isBackgroundServiceRunning(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("running", BackgroundLocationService.isRunning);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                String packageName = context.getPackageName();
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                boolean ignoring = pm != null && pm.isIgnoringBatteryOptimizations(packageName);

                if (!ignoring) {
                    Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    intent.setData(Uri.parse("package:" + packageName));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                }

                JSObject ret = new JSObject();
                ret.put("alreadyIgnored", ignoring);
                call.resolve(ret);
                return;
            } catch (Exception e) {
                // Fallback to general battery settings
                try {
                    Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                    call.resolve();
                    return;
                } catch (Exception ex) {
                    call.reject("Failed to open battery settings: " + ex.getMessage());
                    return;
                }
            }
        }
        call.resolve();
    }
}
