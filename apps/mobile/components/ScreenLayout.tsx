import React, { type ReactElement, type ReactNode, useContext } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  type DimensionValue,
  type RefreshControlProps,
} from "react-native";
import { useNavigation, useNavigationState, useRoute } from "@react-navigation/native";
import { BottomTabBarHeightContext } from "@react-navigation/bottom-tabs";
import { HeaderHeightContext } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeColors } from "../hooks/useThemeColors";
import { ScreenBackButton } from "./ScreenBackButton";
import { ScreenMenuButton } from "./ScreenMenuButton";
import { useOptionalEventDrawer } from "../src/navigation/EventDrawerContext";

interface ScreenLayoutProps {
  title?: string;
  subtitle?: string;
  /** Force show/hide back chevron. Default: this focused screen can go back in-stack. */
  showBack?: boolean;
  /**
   * Show the event drawer hamburger. Defaults to true on tab roots
   * inside the event shell.
   */
  showMenu?: boolean;
  maxW?: string | number;
  /** Trailing control in the in-screen header (e.g. Snooze). */
  headerRight?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  /**
   * When false, skip the outer ScrollView so children can own scrolling
   * (e.g. FlatList). Default true.
   */
  scroll?: boolean;
  /** With scroll={false}, let the child list run to the bottom edge. */
  listToBottom?: boolean;
  children: ReactNode;
}

export function ScreenLayout({
  title,
  subtitle,
  showBack,
  showMenu,
  maxW = "960",
  headerRight,
  refreshControl,
  scroll = true,
  listToBottom = false,
  children,
}: ScreenLayoutProps) {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const drawer = useOptionalEventDrawer();
  const { bg, text, muted } = useThemeColors();

  const maxWidth: DimensionValue =
    typeof maxW === "number"
      ? maxW
      : maxW.endsWith("%")
        ? (maxW as DimensionValue)
        : Number(maxW) || 960;

  const inEventShell = drawer != null;
  // Main + tab stacks are headerless; only trust a native header when one
  // is actually present. Prefer safe-area padding so content clears the status bar.
  const nativeHeaderVisible = !inEventShell && headerHeight > 0;

  // Reactive + focus-aware: only the focused stack screen shows back, so a
  // covered Overview doesn't freeze with a chevron after a push.
  const stackCanGoBack = useNavigationState((state) => {
    if (!state) return false;
    const index = state.index ?? 0;
    if (index <= 0) return false;
    const focused = state.routes[index];
    return focused?.key === route.key;
  });

  const showBackButton =
    showBack ?? (!nativeHeaderVisible && stackCanGoBack);
  const showMenuButton =
    showMenu ?? (inEventShell && !showBackButton);

  const topPad = (nativeHeaderVisible ? 0 : insets.top) + 16;
  const bottomPad =
    tabBarHeight > 0 ? tabBarHeight + 20 : Math.max(insets.bottom, 16) + 16;

  const header =
    showBackButton || showMenuButton || title || headerRight ? (
      <View style={styles.header}>
        {showBackButton ? (
          <ScreenBackButton />
        ) : showMenuButton ? (
          <ScreenMenuButton />
        ) : null}
        {title ? (
          <View style={styles.titleBlock}>
            <Text style={[styles.title, { color: text }]}>{title}</Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: muted }]}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={styles.titleBlock} />
        )}
        {headerRight ? (
          <View style={styles.headerRight}>{headerRight}</View>
        ) : null}
      </View>
    ) : subtitle ? (
      <Text style={[styles.subtitle, { color: muted }]}>{subtitle}</Text>
    ) : null;

  if (!scroll) {
    // The tab bar already sits below this view, so a list can run to its edge
    // and pad its own content instead of leaving a dead band.
    const fillBottomPad = listToBottom
      ? tabBarHeight > 0
        ? 0
        : insets.bottom
      : bottomPad;
    return (
      <View style={[styles.root, { backgroundColor: bg }]}>
        <View
          style={[
            styles.content,
            styles.contentFill,
            { paddingTop: topPad, paddingBottom: fillBottomPad },
          ]}
        >
          <View style={[styles.inner, styles.innerFill, { maxWidth }]}>
            {header}
            <View style={styles.bodyFill}>{children}</View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad, paddingBottom: bottomPad },
        ]}
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View style={[styles.inner, { maxWidth }]}>
          {header}
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  contentFill: {
    flex: 1,
    paddingBottom: 0,
  },
  inner: {
    width: "100%",
    alignSelf: "center",
    gap: 16,
  },
  innerFill: {
    flex: 1,
  },
  bodyFill: {
    flex: 1,
    minHeight: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  titleBlock: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  headerRight: {
    flexShrink: 0,
    marginLeft: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
  },
});
