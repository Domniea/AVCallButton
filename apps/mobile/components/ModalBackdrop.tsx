import React from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { BlurView } from "expo-blur";

import { useBlurTarget } from "../providers/BlurTargetProvider";

type ModalBackdropProps = {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Cover the parent. Set false when the scrim should sit in normal flex layout. */
  fill?: boolean;
};

/**
 * Frosted modal scrim matching web: blur plus a dark wash.
 * iOS blurs natively. Android needs the app-root BlurTargetView.
 */
export function ModalBackdrop({
  onPress,
  style,
  accessibilityLabel = "Dismiss",
  fill = true,
}: ModalBackdropProps) {
  const blurTarget = useBlurTarget();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={onPress ? accessibilityLabel : undefined}
      style={[fill ? styles.fill : styles.flex, style]}
    >
      <BlurView
        intensity={48}
        tint="dark"
        blurMethod="dimezisBlurViewSdk31Plus"
        blurTarget={blurTarget ?? undefined}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.wash} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
  },
  flex: {
    flex: 1,
  },
  wash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.38)",
  },
});
