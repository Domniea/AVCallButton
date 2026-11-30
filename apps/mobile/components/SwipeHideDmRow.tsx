import React, { useCallback, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Swipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";

type SwipeHideDmRowProps = {
  children: React.ReactNode;
  onHide: () => void;
  disabled?: boolean;
};

/**
 * Swipe left to reveal Hide — used for DM inbox rows only.
 * History stays on the server; a new message or reopening the DM brings it back.
 */
export function SwipeHideDmRow({
  children,
  onHide,
  disabled = false,
}: SwipeHideDmRowProps) {
  const swipeRef = useRef<SwipeableMethods | null>(null);

  const close = useCallback(() => {
    swipeRef.current?.close();
  }, []);

  const handleHide = useCallback(() => {
    close();
    onHide();
  }, [close, onHide]);

  if (disabled) return <>{children}</>;

  return (
    <Swipeable
      ref={swipeRef}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={() => (
        <View style={styles.actions}>
          <Pressable
            onPress={handleHide}
            style={({ pressed }) => [
              styles.hideBtn,
              pressed && styles.hideBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Hide conversation"
          >
            <Text style={styles.hideLabel}>Hide</Text>
          </Pressable>
        </View>
      )}
    >
      {children}
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  actions: {
    width: 88,
    marginLeft: 8,
    justifyContent: "center",
  },
  hideBtn: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: "#64748b",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  hideBtnPressed: {
    opacity: 0.85,
  },
  hideLabel: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
});
