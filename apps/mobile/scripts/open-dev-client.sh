#!/usr/bin/env bash
# Open the installed dev client against an already-running Metro (:8081).
# Usage: open-dev-client.sh ios|android
set -euo pipefail

PLATFORM="${1:-}"
PORT="${EXPO_METRO_PORT:-8081}"
SCHEME="avcallbutton"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"

if [[ "$PLATFORM" != "ios" && "$PLATFORM" != "android" ]]; then
  echo "Usage: $0 ios|android"
  exit 1
fi

if ! curl -sf "http://127.0.0.1:${PORT}/status" 2>/dev/null | grep -q 'running'; then
  echo "Metro is not running on :${PORT}."
  echo "Start it first: yarn start   (or: yarn --cwd apps/mobile start)"
  exit 1
fi

encoded="$(python3 -c "import urllib.parse; print(urllib.parse.quote('http://127.0.0.1:${PORT}', safe=''))")"
url="exp+${SCHEME}://expo-development-client/?url=${encoded}"

if [[ "$PLATFORM" == "ios" ]]; then
  open -a Simulator 2>/dev/null || true
  for _ in $(seq 1 30); do
    if xcrun simctl list devices booted 2>/dev/null | grep -q Booted; then
      break
    fi
    sleep 1
  done
  xcrun simctl openurl booted "$url" >/dev/null
  echo "Opened iOS against Metro :${PORT}"
  exit 0
fi

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}/bin:$ANDROID_HOME/platform-tools:$PATH"

bash "$ROOT/scripts/android-emulator.sh"
serial="$(adb devices 2>/dev/null | awk 'NR>1 && $1 ~ /^emulator-/ {print $1; exit}')"
adb -s "$serial" reverse "tcp:${PORT}" "tcp:${PORT}" >/dev/null || true
adb -s "$serial" shell am start -a android.intent.action.VIEW -d "$url" >/dev/null
echo "Opened Android against Metro :${PORT}"
