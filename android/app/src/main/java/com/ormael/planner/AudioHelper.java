package com.ormael.planner;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;

public class AudioHelper {

    private static final String PREFS_NAME = "planner_audio_prefs";
    private static final int TYPE_BLE_HEADSET_COMPAT = 26;

    public static boolean isExternalAudioConnected(Context context) {
        if (context == null) return false;
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            AudioDeviceInfo[] devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo device : devices) {
                int type = device.getType();
                if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || type == AudioDeviceInfo.TYPE_USB_HEADSET
                        || type == TYPE_BLE_HEADSET_COMPAT) {
                    return true;
                }
            }
            return false;
        }

        return audioManager.isWiredHeadsetOn()
                || audioManager.isBluetoothA2dpOn()
                || audioManager.isBluetoothScoOn();
    }

    public static boolean applySilentMode(
            Context context,
            boolean enable,
            String preferredMode,
            boolean mutePhoneOnlyWithHeadset
    ) {
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        NotificationManager notifManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (audioManager == null) return false;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        boolean dndGranted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && notifManager != null) {
            dndGranted = notifManager.isNotificationPolicyAccessGranted();
        }

        if (enable) {
            boolean alreadyMutedByApp = prefs.getBoolean("is_muted_by_planner", false);
            if (!alreadyMutedByApp) {
                int curMusic = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                int curRing = audioManager.getStreamVolume(AudioManager.STREAM_RING);
                int curNotif = audioManager.getStreamVolume(AudioManager.STREAM_NOTIFICATION);

                SharedPreferences.Editor editor = prefs.edit();
                if (curMusic > 0) editor.putInt("saved_music_vol", curMusic);
                if (curRing > 0) editor.putInt("saved_ring_vol", curRing);
                if (curNotif > 0) editor.putInt("saved_notif_vol", curNotif);
                editor.putBoolean("is_muted_by_planner", true);
                editor.apply();
            }

            if (dndGranted && "silent".equalsIgnoreCase(preferredMode)) {
                audioManager.setRingerMode(AudioManager.RINGER_MODE_SILENT);
            } else {
                audioManager.setRingerMode(AudioManager.RINGER_MODE_VIBRATE);
            }

            try {
                audioManager.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_MUTE, 0);
                audioManager.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_MUTE, 0);
                audioManager.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_MUTE, 0);
            } catch (Exception ignored) {}

            boolean headsetConnected = isExternalAudioConnected(context);
            if (mutePhoneOnlyWithHeadset && headsetConnected) {
                // Keep AirPods / earphones unmuted while phone ringer & speaker stay silent
                try {
                    audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                    int curMusic = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                    if (curMusic == 0) {
                        int maxMusic = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                        int savedMusic = prefs.getInt("saved_music_vol", Math.max(1, maxMusic / 2));
                        audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, savedMusic, 0);
                    }
                } catch (Exception ignored) {}
            } else {
                try {
                    audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0);
                    audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0);
                } catch (Exception ignored) {}
            }
        } else {
            int maxMusic = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            int maxRing = audioManager.getStreamMaxVolume(AudioManager.STREAM_RING);
            int savedMusic = prefs.getInt("saved_music_vol", Math.max(1, maxMusic / 2));
            int savedRing = prefs.getInt("saved_ring_vol", Math.max(1, maxRing / 2));
            int savedNotif = prefs.getInt("saved_notif_vol", Math.max(1, maxRing / 2));

            audioManager.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
            try {
                audioManager.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_UNMUTE, 0);
                audioManager.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_UNMUTE, 0);
                audioManager.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_UNMUTE, 0);
                audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);

                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, savedMusic, 0);
                audioManager.setStreamVolume(AudioManager.STREAM_RING, savedRing, 0);
                audioManager.setStreamVolume(AudioManager.STREAM_NOTIFICATION, savedNotif, 0);
            } catch (Exception ignored) {}

            prefs.edit().putBoolean("is_muted_by_planner", false).apply();
        }

        return dndGranted;
    }

    public static void syncMusicWithHeadsetState(Context context, boolean mutePhoneOnlyWithHeadset) {
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        boolean headsetConnected = isExternalAudioConnected(context);
        if (mutePhoneOnlyWithHeadset && headsetConnected) {
            try {
                audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                int curMusic = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (curMusic == 0) {
                    int maxMusic = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    int savedMusic = prefs.getInt("saved_music_vol", Math.max(1, maxMusic / 2));
                    audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, savedMusic, 0);
                }
            } catch (Exception ignored) {}
        } else {
            try {
                int curMusic = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (curMusic > 0) {
                    prefs.edit().putInt("saved_music_vol", curMusic).apply();
                }
                audioManager.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0);
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0);
            } catch (Exception ignored) {}
        }
    }
}
