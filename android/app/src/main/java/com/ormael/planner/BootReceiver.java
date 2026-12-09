package com.ormael.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.core.content.ContextCompat;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            SharedPreferences prefs = context.getSharedPreferences("planner_bg_prefs", Context.MODE_PRIVATE);
            boolean enabled = prefs.getBoolean("serviceEnabled", false);
            double lat = Double.longBitsToDouble(prefs.getLong("campusLatBits", Double.doubleToRawLongBits(0.0)));
            double lng = Double.longBitsToDouble(prefs.getLong("campusLngBits", Double.doubleToRawLongBits(0.0)));
            if (enabled && (lat != 0.0 || lng != 0.0)) {
                try {
                    Intent serviceIntent = new Intent(context, BackgroundLocationService.class);
                    ContextCompat.startForegroundService(context, serviceIntent);
                } catch (Exception ignored) {}
            }
        }
    }
}
