import React, { type ReactNode } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { useThemeColors } from "../hooks/useThemeColors";

type BrandMarkSize = "default" | "large" | "hero";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Show brand mark above the title (login / signup). Default true. */
  showBrandMark?: boolean;
  /**
   * `hero` = large soft mark on the screen background.
   * Better for welcome / create account.
   */
  brandMarkSize?: BrandMarkSize;
}

const MARK_SIZE: Record<BrandMarkSize, number> = {
  default: 88,
  large: 120,
  hero: 200,
};

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  showBrandMark = true,
  brandMarkSize = "default",
}: AuthLayoutProps) {
  const { bg, text, muted } = useThemeColors();
  const markPx = MARK_SIZE[brandMarkSize];
  const heroMark = showBrandMark && brandMarkSize === "hero";

  const brandMark = showBrandMark ? (
    <Image
      source={
        heroMark
          ? require("../assets/brand-mark-soft.png")
          : require("../assets/brand-mark.png")
      }
      style={
        heroMark
          ? { width: markPx, height: markPx }
          : {
              width: markPx,
              height: markPx,
              borderRadius: Math.round(markPx * 0.22),
            }
      }
      resizeMode="contain"
      accessibilityLabel="Call Button"
    />
  ) : null;

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View style={styles.column}>
            <View style={styles.header}>
              {brandMark}
              <Text style={[styles.title, { color: text }]}>{title}</Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: muted }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>

            <View style={styles.stack}>
              {children}
              {footer}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 24,
    paddingBottom: 32,
  },
  column: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    gap: 28,
  },
  header: {
    gap: 10,
    alignItems: "center",
  },
  stack: {
    gap: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
  },
});
