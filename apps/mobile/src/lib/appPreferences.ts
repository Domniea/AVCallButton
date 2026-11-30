import AsyncStorage from "@react-native-async-storage/async-storage";

export const REOPEN_LAST_EVENT_KEY = "pref.reopenLastEvent";

/** Default true — matches existing bootstrap behavior. */
export async function getReopenLastEvent(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(REOPEN_LAST_EVENT_KEY);
  if (raw == null) return true;
  return raw === "1" || raw === "true";
}

export async function setReopenLastEvent(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(REOPEN_LAST_EVENT_KEY, enabled ? "1" : "0");
}
