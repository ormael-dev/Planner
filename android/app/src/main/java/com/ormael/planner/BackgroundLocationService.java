package com.ormael.planner;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import androidx.core.app.NotificationCompat;
import java.util.Locale;
import java.util.concurrent.Executor;

public class BackgroundLocationService extends Service implements LocationListener {

    private static final String CHANNEL_ID = "campus_monitor_channel";
    private static final String ALERT_CHANNEL_ID = "campus_alert_channel";
    private static final String BG_PREFS_NAME = "planner_bg_prefs";
    private static final int FOREGROUND_NOTIFICATION_ID = 99881;
    private static final int ARRIVAL_NOTIFICATION_ID = 99882;
    private static final long POLL_INTERVAL_MS = 30000L;

    public static boolean isRunning = false;

    private LocationManager locationManager;
    private double campusLat = 0.0;
    private double campusLng = 0.0;
    private float alertDistance = 150f;
    private boolean silentReminderEnabled = true;
    private boolean campusVoiceEnabled = true;
    private boolean mutePhoneOnlyWithHeadset = true;
    private String todayScheduleSummary = "";

    private boolean isInsideCampus = false;
    private String lastArrivalDate = "";
    private TextToSpeech bgTts = null;
    private AudioDeviceCallback audioDeviceCallback = null;
    private final Handler pollHandler = new Handler(Looper.getMainLooper());
    private long lastLocationTimestamp = 0L;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!isRunning) return;
            pollLocationNow();
            pollHandler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        createNotificationChannels();
        registerHeadsetCallback();
        loadPersistedState();
    }

    private void loadPersistedState() {
        SharedPreferences prefs = getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
        campusLat = Double.longBitsToDouble(prefs.getLong("campusLatBits", Double.doubleToRawLongBits(0.0)));
        campusLng = Double.longBitsToDouble(prefs.getLong("campusLngBits", Double.doubleToRawLongBits(0.0)));
        alertDistance = prefs.getFloat("alertDistance", 150f);
        silentReminderEnabled = prefs.getBoolean("silentReminderEnabled", true);
        campusVoiceEnabled = prefs.getBoolean("campusVoiceEnabled", true);
        mutePhoneOnlyWithHeadset = prefs.getBoolean("mutePhoneOnlyWithHeadset", true);
        todayScheduleSummary = prefs.getString("todayScheduleSummary", "");
        isInsideCampus = prefs.getBoolean("isInsideCampus", false);
        lastArrivalDate = prefs.getString("lastArrivalDate", "");
    }

    private void savePersistedConfig() {
        SharedPreferences prefs = getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putLong("campusLatBits", Double.doubleToRawLongBits(campusLat))
                .putLong("campusLngBits", Double.doubleToRawLongBits(campusLng))
                .putFloat("alertDistance", alertDistance)
                .putBoolean("silentReminderEnabled", silentReminderEnabled)
                .putBoolean("campusVoiceEnabled", campusVoiceEnabled)
                .putBoolean("mutePhoneOnlyWithHeadset", mutePhoneOnlyWithHeadset)
                .putString("todayScheduleSummary", todayScheduleSummary != null ? todayScheduleSummary : "")
                .putBoolean("serviceEnabled", true)
                .apply();
    }

    private void registerHeadsetCallback() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            audioDeviceCallback = new AudioDeviceCallback() {
                @Override
                public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                    if (isInsideCampus && silentReminderEnabled) {
                        AudioHelper.syncMusicWithHeadsetState(BackgroundLocationService.this, mutePhoneOnlyWithHeadset);
                    }
                }

                @Override
                public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                    if (isInsideCampus && silentReminderEnabled) {
                        AudioHelper.syncMusicWithHeadsetState(BackgroundLocationService.this, mutePhoneOnlyWithHeadset);
                    }
                }
            };
            am.registerAudioDeviceCallback(audioDeviceCallback, new Handler(Looper.getMainLooper()));
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        loadPersistedState();
        if (intent != null) {
            if (intent.hasExtra("campusLat")) {
                campusLat = intent.getDoubleExtra("campusLat", campusLat);
            }
            if (intent.hasExtra("campusLng")) {
                campusLng = intent.getDoubleExtra("campusLng", campusLng);
            }
            if (intent.hasExtra("alertDistance")) {
                alertDistance = intent.getFloatExtra("alertDistance", alertDistance);
            }
            if (intent.hasExtra("silentReminderEnabled")) {
                silentReminderEnabled = intent.getBooleanExtra("silentReminderEnabled", silentReminderEnabled);
            }
            if (intent.hasExtra("campusVoiceEnabled")) {
                campusVoiceEnabled = intent.getBooleanExtra("campusVoiceEnabled", campusVoiceEnabled);
            }
            if (intent.hasExtra("mutePhoneOnlyWithHeadset")) {
                mutePhoneOnlyWithHeadset = intent.getBooleanExtra("mutePhoneOnlyWithHeadset", mutePhoneOnlyWithHeadset);
            }
            String summaryExtra = intent.getStringExtra("todayScheduleSummary");
            if (summaryExtra != null) {
                todayScheduleSummary = summaryExtra;
            }
            savePersistedConfig();
        }

        // Start Foreground Notification
        Notification notification = buildForegroundNotification("Watching campus proximity...");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(FOREGROUND_NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } else {
            startForeground(FOREGROUND_NOTIFICATION_ID, notification);
        }

        isRunning = true;
        startLocationTracking();
        pollHandler.removeCallbacks(pollRunnable);
        pollHandler.postDelayed(pollRunnable, POLL_INTERVAL_MS);

        return START_STICKY;
    }

    private void startLocationTracking() {
        if (locationManager == null) return;

        try {
            locationManager.removeUpdates(this);

            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 10000L, 5f, this);
            }
            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000L, 5f, this);
            }
            if (locationManager.isProviderEnabled(LocationManager.PASSIVE_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.PASSIVE_PROVIDER, 10000L, 5f, this);
            }

            pollLocationNow();
        } catch (SecurityException se) {
            updateNotification("Location permission required (Allow all the time)");
        } catch (Exception e) {
            // Ignore startup error
        }
    }

    private void pollLocationNow() {
        if (locationManager == null || (campusLat == 0.0 && campusLng == 0.0)) return;

        PowerManager.WakeLock wakeLock = null;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Planner:BgLocationPoll");
                wakeLock.acquire(5000L);
            }

            Location best = getBestLastKnownLocation();
            if (best != null) {
                onLocationChanged(best);
            }

            // On Android 11+, actively request a fresh single fix if last fix is stale (>25s)
            boolean isStale = (best == null) || (System.currentTimeMillis() - best.getTime() > 25000L);
            if (isStale && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Executor mainExec = getMainExecutor();
                if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    locationManager.getCurrentLocation(LocationManager.NETWORK_PROVIDER, null, mainExec, loc -> {
                        if (loc != null) onLocationChanged(loc);
                    });
                }
                if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    locationManager.getCurrentLocation(LocationManager.GPS_PROVIDER, null, mainExec, loc -> {
                        if (loc != null) onLocationChanged(loc);
                    });
                }
            }
        } catch (SecurityException se) {
            updateNotification("Location permission required (Allow all the time)");
        } catch (Exception ignored) {
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {}
            }
        }
    }

    private Location getBestLastKnownLocation() throws SecurityException {
        Location best = null;
        String[] providers = new String[]{
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        };
        for (String p : providers) {
            if (!locationManager.isProviderEnabled(p)) continue;
            Location loc = locationManager.getLastKnownLocation(p);
            if (loc == null) continue;
            if (best == null || loc.getTime() > best.getTime()) {
                best = loc;
            }
        }
        return best;
    }

    @Override
    public void onLocationChanged(Location location) {
        if (location == null || (campusLat == 0.0 && campusLng == 0.0)) return;
        lastLocationTimestamp = System.currentTimeMillis();

        float[] results = new float[1];
        Location.distanceBetween(location.getLatitude(), location.getLongitude(), campusLat, campusLng, results);
        float distanceMeters = results[0];

        boolean nowInside = distanceMeters <= alertDistance;
        String statusText = String.format("Campus: %.0fm away (%s)", distanceMeters, nowInside ? "Inside" : "Outside");
        updateNotification(statusText);

        String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        SharedPreferences prefs = getSharedPreferences(BG_PREFS_NAME, Context.MODE_PRIVATE);

        // Arrival Transition
        if (nowInside && !isInsideCampus) {
            isInsideCampus = true;
            prefs.edit().putBoolean("isInsideCampus", true).apply();

            // 1. Set silent mode if enabled
            if (silentReminderEnabled) {
                setDeviceSilent(true);
            }

            // 2. Dispatch arrival alert + voice briefing if not already sent today
            if (!today.equals(lastArrivalDate)) {
                lastArrivalDate = today;
                prefs.edit().putString("lastArrivalDate", today).apply();
                dispatchArrivalAlert((int) distanceMeters);
                if (campusVoiceEnabled && todayScheduleSummary != null && !todayScheduleSummary.trim().isEmpty()) {
                    speakCampusBriefing(todayScheduleSummary);
                }
            }
        } else if (!nowInside && isInsideCampus) {
            // Departure Transition
            isInsideCampus = false;
            prefs.edit().putBoolean("isInsideCampus", false).apply();
            if (silentReminderEnabled) {
                setDeviceSilent(false);
            }
            dispatchDepartureAlert((int) distanceMeters);
        }
    }

    private void setDeviceSilent(boolean silent) {
        try {
            AudioHelper.applySilentMode(this, silent, "silent", mutePhoneOnlyWithHeadset);
        } catch (Exception e) {
            // Ignore audio adjustment issues
        }
    }

    private void speakCampusBriefing(String text) {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                int curVol = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                if (curVol == 0) {
                    int maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, maxVol / 2), 0);
                }
            }
            if (bgTts != null) {
                bgTts.stop();
                bgTts.shutdown();
            }
            bgTts = new TextToSpeech(this, status -> {
                if (status == TextToSpeech.SUCCESS && bgTts != null) {
                    bgTts.setLanguage(Locale.US);
                    bgTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "CampusArrivalTTS");
                }
            });
        } catch (Exception ignored) {}
    }

    private void dispatchArrivalAlert(int distanceMeters) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.beep);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_planner)
            .setContentTitle("You're near campus")
            .setContentText("Phone silenced for classes. Good luck with your schedule today!")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setSound(soundUri)
            .setVibrate(new long[]{0, 300, 200, 300});

        nm.notify(ARRIVAL_NOTIFICATION_ID, builder.build());
    }

    private void dispatchDepartureAlert(int distanceMeters) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_planner)
            .setContentTitle("Left campus perimeter")
            .setContentText("Phone restored to normal ringtone sound.")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pi)
            .setAutoCancel(true);

        nm.notify(ARRIVAL_NOTIFICATION_ID + 1, builder.build());
    }

    private Notification buildForegroundNotification(String statusText) {
        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_planner)
            .setContentTitle("Planner Campus Monitor")
            .setContentText(statusText)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setContentIntent(pi)
            .build();
    }

    private void updateNotification(String statusText) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(FOREGROUND_NOTIFICATION_ID, buildForegroundNotification(statusText));
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            // 1. Silent ongoing monitor channel
            NotificationChannel monitorChannel = new NotificationChannel(
                CHANNEL_ID,
                "Campus Background Monitor",
                NotificationManager.IMPORTANCE_LOW
            );
            monitorChannel.setDescription("Keeps campus proximity tracking active in background");
            monitorChannel.setShowBadge(false);
            nm.createNotificationChannel(monitorChannel);

            // 2. High priority alert channel with sound
            NotificationChannel alertChannel = new NotificationChannel(
                ALERT_CHANNEL_ID,
                "Campus Arrival Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            alertChannel.setDescription("Arrival notifications and silent mode triggers");
            alertChannel.enableVibration(true);
            Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.beep);
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
                .build();
            alertChannel.setSound(soundUri, audioAttributes);
            nm.createNotificationChannel(alertChannel);
        }
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        pollHandler.removeCallbacks(pollRunnable);
        if (locationManager != null) {
            try {
                locationManager.removeUpdates(this);
            } catch (Exception e) {
                // Ignore
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallback != null) {
            try {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) am.unregisterAudioDeviceCallback(audioDeviceCallback);
            } catch (Exception ignored) {}
        }
        if (bgTts != null) {
            try {
                bgTts.stop();
                bgTts.shutdown();
            } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}
}
