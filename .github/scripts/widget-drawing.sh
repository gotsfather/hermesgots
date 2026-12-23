#!/usr/bin/env bash
# Runs the widget drawing test on the device adb holds, from the Android project's folder, and brings
# its pictures back. The APKs are installed by hand rather than by `connectedDebugAndroidTest`, which
# removes the app, and the pictures with it, as soon as the test ends.
set -uo pipefail

app=dev.hermesgots
./gradlew :app:assembleDebug :app:assembleDebugAndroidTest --no-daemon || exit 1
adb install -r app/build/outputs/apk/debug/app-debug.apk || exit 1
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk || exit 1
said=$(adb shell am instrument -w -e class "$app.LocalWidgetWebTest" "$app.test/androidx.test.runner.AndroidJUnitRunner")
echo "$said"
adb pull "/sdcard/Android/data/$app/files/widget-test" widget-pictures || true
adb logcat -d -t 400 chromium:V AndroidRuntime:E '*:S'
# `am instrument` exits 0 whatever the tests did, so its own words are the verdict.
grep -q '^OK (' <<< "$said"
