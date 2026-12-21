import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  PropsWithChildren,
} from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ColorMode } from "@av/ui";
import { getSemanticPalette } from "@av/ui";

export type ColorModePreference = "system" | ColorMode;

const COLOR_MODE_PREF_KEY = "pref.colorMode";

type ColorModeContextValue = {
  colorMode: ColorMode;
  preference: ColorModePreference;
  setColorMode: (mode: ColorMode) => void;
  setPreference: (preference: ColorModePreference) => void;
  toggleColorMode: () => void;
  palette: ReturnType<typeof getSemanticPalette>;
};

const ColorModeContext = createContext<ColorModeContextValue | null>(null);

function resolveSystemMode(scheme: string | null | undefined): ColorMode {
  return scheme === "dark" ? "dark" : "light";
}

function isPreference(value: string | null): value is ColorModePreference {
  return value === "system" || value === "light" || value === "dark";
}

/**
 * App color mode follows the device by default.
 * Do NOT call Appearance.setColorScheme — that flips the system scheme and
 * makes React Native LogBox banners unreadable (blank yellow bars).
 */
export function ColorModeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] =
    useState<ColorModePreference>("system");

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(COLOR_MODE_PREF_KEY).then((raw) => {
      if (cancelled || !isPreference(raw)) return;
      setPreferenceState(raw);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const colorMode =
    preference === "system" ? resolveSystemMode(systemScheme) : preference;

  const setPreference = useCallback((next: ColorModePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(COLOR_MODE_PREF_KEY, next);
  }, []);

  const setColorMode = useCallback(
    (mode: ColorMode) => {
      setPreference(mode);
    },
    [setPreference],
  );

  const toggleColorMode = useCallback(() => {
    setPreference(colorMode === "light" ? "dark" : "light");
  }, [colorMode, setPreference]);

  const value = useMemo(
    () => ({
      colorMode,
      preference,
      setColorMode,
      setPreference,
      toggleColorMode,
      palette: getSemanticPalette(colorMode),
    }),
    [colorMode, preference, setColorMode, setPreference, toggleColorMode],
  );

  return (
    <ColorModeContext.Provider value={value}>
      {children}
    </ColorModeContext.Provider>
  );
}

export function useColorMode() {
  const ctx = useContext(ColorModeContext);
  if (!ctx) {
    throw new Error("useColorMode must be used within ColorModeProvider");
  }
  return ctx;
}

export function useColorModeValue<T>(light: T, dark: T): T {
  const { colorMode } = useColorMode();
  return colorMode === "dark" ? dark : light;
}
