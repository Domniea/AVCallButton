import "react-native-get-random-values";

import React, { useEffect } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BlurTargetProvider } from "./providers/BlurTargetProvider";
import { ClientProviders } from "./providers/ClientProvidersWrapper";
import RootNavigator from "./src/navigation/RootNavigator";

export default function App() {
  useEffect(() => {
    if (!__DEV__) return;
    const g = globalThis as typeof globalThis & {
      onunhandledrejection?: ((event: {
        reason?: unknown;
      }) => void) | null;
    };
    const previous = g.onunhandledrejection;
    g.onunhandledrejection = (event) => {
      const reason = event?.reason;
      console.error(
        "[unhandledRejection]",
        reason,
        reason instanceof Error ? reason.stack : undefined,
      );
      previous?.(event);
    };
    return () => {
      g.onunhandledrejection = previous ?? null;
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <BlurTargetProvider>
        <ClientProviders>
          <RootNavigator />
        </ClientProviders>
      </BlurTargetProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
