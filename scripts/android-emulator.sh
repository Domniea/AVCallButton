#!/usr/bin/env bash
# Boot Pixel_10_API_36 if needed (detached). No Metro.
set -euo pipefail

AVD_NAME="${ANDROID_AVD_NAME:-Pixel_10_API_36}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"
JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"

export ANDROID_HOME ANDROID_SDK_ROOT JAVA_HOME
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"

if [[ ! -x "$ANDROID_HOME/emulator/emulator" ]]; then
  echo "Android emulator not found at $ANDROID_HOME/emulator/emulator"
  exit 1
fi

if ! emulator -list-avds 2>/dev/null | grep -qx "$AVD_NAME"; then
  echo "AVD '$AVD_NAME' not found."
  emulator -list-avds
  exit 1
fi

adb start-server >/dev/null

boot_completed() {
  local serial="$1"
  [[ "$(adb -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]
}

serial_ready() {
  local serial
  serial="$(adb devices 2>/dev/null | awk 'NR>1 && $1 ~ /^emulator-/ {print $1; exit}')"
  if [[ -n "$serial" ]] && boot_completed "$serial"; then
    echo "$serial"
    return 0
  fi
  return 1
}

if serial="$(serial_ready)"; then
  echo "Android emulator already running: $serial"
  adb devices -l
  exit 0
fi

echo "Starting AVD: $AVD_NAME"
nohup emulator -avd "$AVD_NAME" -netdelay none -netspeed full \
  >/tmp/avcallbutton-android-emulator.log 2>&1 &
disown || true

echo "Waiting for $AVD_NAME to come online..."
for _ in $(seq 1 90); do
  if serial="$(serial_ready)"; then
    echo "Emulator ready: $serial"
    adb devices -l
    exit 0
  fi
  sleep 2
done

echo "Timed out waiting for emulator '$AVD_NAME'."
adb devices -l || true
exit 1
