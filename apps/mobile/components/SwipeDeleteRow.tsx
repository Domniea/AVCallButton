import React, { useCallback, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Swipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";

type SwipeDeleteRowProps = {
  children: React.ReactNode;
  onDelete: () => void;
  disabled?: boolean;
  label?: string;
};

/**
 * Swipe left to reveal Delete — used for destructive list rows (e.g. room files).
 */
export function SwipeDeleteRow({
  children,
  onDelete,
  disabled = false,
  label = "Delete",
}: SwipeDeleteRowProps) {
  const swipeRef = useRef<SwipeableMethods | null>(null);

  const close = useCallback(() => {
    swipeRef.current?.close();
  }, []);

  const handleDelete = useCallback(() => {
    close();
    onDelete();
  }, [close, onDelete]);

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
            onPress={handleDelete}
            style={({ pressed }) => [
              styles.deleteBtn,
              pressed && styles.deleteBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <Text style={styles.deleteLabel}>{label}</Text>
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
  deleteBtn: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  deleteBtnPressed: {
    opacity: 0.85,
  },
  deleteLabel: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
});
