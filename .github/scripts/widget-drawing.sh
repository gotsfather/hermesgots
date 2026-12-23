#!/usr/bin/env bash
# Runs the widget drawing test on the device adb holds, from the Android project's folder, and brings
# its pictures back. The APKs are installed by hand rather than by `connectedDebugAndroidTest`, which
# removes the app, and the pictures with it, as soon as the test ends.
set -uo pipefail

app=dev.hermesgots
./gradlew :app:assembleDebug :app:assembleDebugAndroidTest --no-daemon || exit 1
adb install -r app/build/outputs/apk/debug/app-debug.apk || exit 1
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk || exit 1
adb logcat -G 16M
adb logcat -c
# More than once: what a sleeping phone does to a drawing doesn't show on every run.
failed=0
for run in 1 2 3 4 5 6; do
  said=$(adb shell am instrument -w -e class "$app.LocalWidgetWebTest" "$app.test/androidx.test.runner.AndroidJUnitRunner")
  echo "run $run: $said"
  # `am instrument` exits 0 whatever the tests did, so its own words are the verdict.
  grep -q '^OK (' <<< "$said" || failed=$((failed + 1))
done
adb pull "/sdcard/Android/data/$app/files/widget-test" widget-pictures || true
adb logcat -d -b main,system,crash | grep -E "AndroidRuntime|chromium|cr_|DEBUG  |WebView|TestRunner|libc |Activity(Task)?Manager|PowerManagerService|SIG:|am_|lowmemory|lmkd" | grep -v InputMethodManager | tail -900
for picture in widget-pictures/*.png widget-pictures/*/*.png; do
  if [ -f "$picture" ]; then echo "PICTURE $picture $(base64 -w0 "$picture")"; fi
done
echo "$failed of 6 runs failed"
[ "$failed" -eq 0 ]
