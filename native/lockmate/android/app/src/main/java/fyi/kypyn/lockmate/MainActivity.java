package fyi.kypyn.lockmate;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Local managed-device pilot. No usage tracking, network permission, remote
 * commands, accessibility service, or system/critical app blocking.
 */
public final class MainActivity extends Activity {
    private DevicePolicyManager policy;
    private ComponentName admin;
    private SharedPreferences prefs;
    private LinearLayout body;
    private TextView message;
    private static final String OWNED = "owned_suspensions";
    private static final int GREEN = Color.rgb(23,107,73);
    private static final int DARK = Color.rgb(20,47,48);
    private static final int MUTED = Color.rgb(64,90,86);
    private String lastMessage = "";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        policy = getSystemService(DevicePolicyManager.class);
        admin = new ComponentName(this, LockMateAdminReceiver.class);
        prefs = getSharedPreferences("local_policy", MODE_PRIVATE);
    }

    @Override protected void onResume() {
        super.onResume();
        draw();
    }

    private boolean authorised() {
        return policy != null && policy.isDeviceOwnerApp(getPackageName()) && policy.isAdminActive(admin);
    }

    private int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private TextView text(String value, float size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value); v.setTextSize(size); v.setTextColor(color);
        if (bold) v.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD);
        v.setPadding(0, dp(4), 0, dp(7));
        return v;
    }

    private Button button(String label, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(label); b.setAllCaps(false); b.setMinHeight(dp(48)); b.setOnClickListener(click);
        return b;
    }

    private Set<String> recorded() { return new HashSet<>(prefs.getStringSet(OWNED, new HashSet<>())); }

    private boolean record(String pkg, boolean add) {
        Set<String> entries = recorded();
        if (add) entries.add(pkg); else entries.remove(pkg);
        // Persist before a suspension so a crash is recoverable. No secrets or content.
        return prefs.edit().putStringSet(OWNED, entries).commit();
    }

    private boolean suspended(String pkg) throws PackageManager.NameNotFoundException {
        return policy.isPackageSuspended(admin, pkg);
    }

    private Map<String, String> candidates() {
        PackageManager pm = getPackageManager();
        Set<String> exclusions = new HashSet<>();
        exclusions.add(getPackageName());
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo info : pm.queryIntentActivities(home, 0)) exclusions.add(info.activityInfo.packageName);
        android.telecom.TelecomManager telecom = getSystemService(android.telecom.TelecomManager.class);
        if (telecom != null && telecom.getDefaultDialerPackage() != null) exclusions.add(telecom.getDefaultDialerPackage());
        String sms = android.provider.Telephony.Sms.getDefaultSmsPackage(this);
        if (sms != null) exclusions.add(sms);
        List<ComponentName> admins = policy.getActiveAdmins();
        if (admins != null) for (ComponentName c : admins) exclusions.add(c.getPackageName());
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Map<String,String> apps = new LinkedHashMap<>();
        for (ResolveInfo info : pm.queryIntentActivities(launcher, 0)) {
            ApplicationInfo app = info.activityInfo.applicationInfo;
            if (exclusions.contains(app.packageName)) continue;
            if ((app.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0) continue;
            apps.put(app.packageName, app.loadLabel(pm).toString());
        }
        return apps;
    }

    private void draw() {
        ScrollView scroll = new ScrollView(this);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL); body.setPadding(dp(20),dp(32),dp(20),dp(30));
        body.setBackgroundColor(Color.rgb(238,246,244));
        // Respect status/navigation insets even when targeting edge-to-edge Android versions.
        body.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(dp(20), dp(22) + insets.getSystemWindowInsetTop(), dp(20), dp(22) + insets.getSystemWindowInsetBottom());
            return insets;
        });
        scroll.addView(body); setContentView(scroll);
        body.addView(text("Kypyn   /   LockMate",16,GREEN,true));
        body.addView(text("Android App Locker",30,DARK,true));
        body.addView(text("Local managed-device pilot · No remote connection",14,MUTED,false));
        message = text(lastMessage,15,GREEN,true);
        body.addView(message);
        if (!authorised()) {
            body.addView(text("Device owner not configured",20,DARK,true));
            body.addView(text("Nothing is locked by this app. Use the documented provisioning procedure only on an authorised spare device or emulator. Normal installation does not grant app suspension access.",15,MUTED,false));
            body.addView(button("Refresh device status",v -> draw()));
            return;
        }
        body.addView(text("Device owner verified",18,GREEN,true));
        body.addView(text("Protect only applications you are authorised to manage. Suspension prevents launch and can hide notifications. The Android system may reject essential packages.",14,MUTED,false));
        body.addView(button("Refresh application list",v -> draw()));
        body.addView(button("Unlock all LockMate apps",v -> new AlertDialog.Builder(this)
            .setTitle("Restore all LockMate restrictions?")
            .setMessage("Only applications recorded as suspended by this client will be restored.")
            .setNegativeButton("Cancel",null)
            .setPositiveButton("Unlock all",(d,w) -> unlockAll()).show()));
        Map<String,String> apps;
        try { apps = candidates(); }
        catch (RuntimeException e) { body.addView(text("Unable to enumerate apps. Check device-owner state.",15,DARK,true)); return; }
        // Include previously owned entries even if missing from launcher results.
        for (String pkg : recorded()) apps.putIfAbsent(pkg,pkg);
        List<Map.Entry<String,String>> entries = new ArrayList<>(apps.entrySet());
        entries.sort(Comparator.comparing(e -> e.getValue().toLowerCase(java.util.Locale.ROOT)));
        if (entries.isEmpty()) body.addView(text("No eligible third-party launcher apps found.",15,MUTED,false));
        for (Map.Entry<String,String> entry : entries) addRow(entry.getKey(),entry.getValue());
    }

    private void addRow(String pkg, String label) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL); card.setPadding(dp(14),dp(12),dp(14),dp(12));
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(Color.WHITE); bg.setCornerRadius(dp(12)); bg.setStroke(dp(1),Color.rgb(216,229,224)); card.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1,-2);
        lp.setMargins(0,dp(8),0,0); body.addView(card,lp);
        card.addView(text(label,18,DARK,true)); card.addView(text(pkg,12,MUTED,false));
        boolean owned = recorded().contains(pkg), blocked;
        try { blocked = suspended(pkg); }
        catch (PackageManager.NameNotFoundException e) {
            card.addView(text("No longer installed",14,MUTED,false));
            if (owned) card.addView(button("Remove stale record",v -> { record(pkg,false); lastMessage="Stale record removed."; draw(); }));
            return;
        } catch (RuntimeException e) {
            card.addView(text("Status unavailable",14,MUTED,false)); return;
        }
        card.addView(text(blocked ? (owned ? "Locked by LockMate" : "Suspended by another policy") : (owned ? "Recovery record; currently unlocked" : "Unlocked"),14,blocked?GREEN:MUTED,true));
        if (blocked && !owned) return;
        Button toggle = button(owned ? "Unlock / clear record" : "Lock app",v -> {
            if (owned) change(pkg,false);
            else new AlertDialog.Builder(this).setTitle("Lock " + label + "?")
                .setMessage("Android will suspend this app for the current managed user. Notifications may stop. You can restore it in LockMate.")
                .setNegativeButton("Cancel",null).setPositiveButton("Lock",(d,w) -> change(pkg,true)).show();
        });
        toggle.setContentDescription((owned?"Unlock ":"Lock ")+label);
        card.addView(toggle);
    }

    private String changeOne(String pkg, boolean lock) {
        if (!authorised()) return "Device-owner authorisation is missing.";
        try {
            if (lock) {
                if (!candidates().containsKey(pkg)) return "This package is not eligible.";
                if (suspended(pkg)) return "Already suspended; existing policy was not changed.";
                if (!record(pkg,true)) return "Could not save the recovery record. No device change made.";
                String[] rejected = policy.setPackagesSuspended(admin,new String[]{pkg},true);
                if (Arrays.asList(rejected).contains(pkg) || !suspended(pkg)) {
                    if (!suspended(pkg)) record(pkg,false);
                    return "Android did not confirm suspension.";
                }
                return "Locked.";
            }
            if (!recorded().contains(pkg)) return "Refused to modify an unowned restriction.";
            if (!suspended(pkg)) return record(pkg,false) ? "Already unlocked; recovery record cleared." : "Recovery record could not be cleared.";
            String[] rejected = policy.setPackagesSuspended(admin,new String[]{pkg},false);
            if (Arrays.asList(rejected).contains(pkg) || suspended(pkg)) return "Android did not confirm restoration; record retained.";
            return record(pkg,false) ? "Unlocked." : "Unlocked; recovery record retained.";
        } catch (PackageManager.NameNotFoundException e) {
            if (!lock) { record(pkg,false); return "App no longer installed."; }
            return "App not found.";
        } catch (RuntimeException e) {
            return "Operation not confirmed; inspect the device and use recovery if necessary.";
        }
    }

    private void change(String pkg, boolean lock) {
        lastMessage = pkg + ": " + changeOne(pkg,lock);
        draw(); message.announceForAccessibility(lastMessage);
    }

    private void unlockAll() {
        Set<String> entries = recorded();
        StringBuilder result = new StringBuilder();
        for (String pkg : entries) result.append(pkg).append(": ").append(changeOne(pkg,false)).append("\n");
        lastMessage = entries.isEmpty() ? "No recorded restrictions." : result.toString().trim();
        draw(); message.announceForAccessibility(lastMessage);
    }
}
