import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import {
  cropAvatarRegion,
  type AvatarCropSource,
  type PickedAvatar,
} from "../src/lib/profileAvatar";

type AvatarCropModalProps = {
  source: AvatarCropSource | null;
  onCancel: () => void;
  onConfirm: (picked: PickedAvatar) => void;
};

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const OUTPUT_SIZE = 512;

/**
 * Circular avatar crop: pan + pinch under a circle mask, then export a square
 * that matches the visible circle (avatar clips to circle when shown).
 */
export function AvatarCropModal({
  source,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const insets = useSafeAreaInsets();
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const cropDiameter = useMemo(() => {
    if (layout.width <= 0 || layout.height <= 0) return 0;
    return Math.min(layout.width, layout.height) * 0.78;
  }, [layout.height, layout.width]);

  const baseScale = useMemo(() => {
    if (!source || cropDiameter <= 0) return 1;
    return cropDiameter / Math.min(source.width, source.height);
  }, [cropDiameter, source]);

  const imageBase = useMemo(() => {
    if (!source || cropDiameter <= 0 || layout.width <= 0) return null;
    const width = source.width * baseScale;
    const height = source.height * baseScale;
    return {
      width,
      height,
      left: layout.width / 2 - width / 2,
      top: layout.height / 2 - height / 2,
    };
  }, [baseScale, cropDiameter, layout.height, layout.width, source]);

  useEffect(() => {
    scale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    startScale.value = 1;
    startX.value = 0;
    startY.value = 0;
    setError(null);
    setBusy(false);
  }, [source?.uri]); // eslint-disable-line react-hooks/exhaustive-deps -- reset on new photo

  const pinch = Gesture.Pinch()
    .onBegin(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.min(
        MAX_SCALE,
        Math.max(MIN_SCALE, startScale.value * e.scale),
      );
    });

  const pan = Gesture.Pan()
    .onBegin(() => {
      startX.value = translateX.value;
      startY.value = translateY.value;
    })
    .onUpdate((e) => {
      translateX.value = startX.value + e.translationX;
      translateY.value = startY.value + e.translationY;
    });

  const composed = Gesture.Simultaneous(pinch, pan);

  const transformStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const performCrop = useCallback(
    (S: number, tx: number, ty: number) => {
      if (!source || cropDiameter <= 0) return;
      setBusy(true);
      setError(null);

      const cropSize = cropDiameter / (baseScale * S);
      const originX = source.width / 2 - cropSize / 2 - tx / (baseScale * S);
      const originY = source.height / 2 - cropSize / 2 - ty / (baseScale * S);

      void (async () => {
        try {
          const picked = await cropAvatarRegion(source, {
            originX,
            originY,
            size: cropSize,
            outputSize: OUTPUT_SIZE,
          });
          onConfirm(picked);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Could not crop photo.",
          );
        } finally {
          setBusy(false);
        }
      })();
    },
    [baseScale, cropDiameter, onConfirm, source],
  );

  const onUse = useCallback(() => {
    if (!source || cropDiameter <= 0 || busy) return;
    // Snapshot transform on the UI thread — reading shared values from JS on
    // Android (esp. New Arch) can stall or return stale values mid-gesture.
    runOnUI(() => {
      "worklet";
      const S = scale.value;
      const tx = translateX.value;
      const ty = translateY.value;
      runOnJS(performCrop)(S, tx, ty);
    })();
  }, [busy, cropDiameter, performCrop, scale, source, translateX, translateY]);

  const cx = layout.width / 2;
  const cy = layout.height / 2;
  const radius = cropDiameter / 2;

  // evenodd path: full stage minus circle hole (more reliable than SVG Mask on RN).
  const dimPath =
    layout.width > 0 && radius > 0
      ? [
          `M0 0H${layout.width}V${layout.height}H0Z`,
          `M${cx} ${cy - radius}`,
          `A${radius} ${radius} 0 1 0 ${cx} ${cy + radius}`,
          `A${radius} ${radius} 0 1 0 ${cx} ${cy - radius}`,
          "Z",
        ].join(" ")
      : null;

  return (
    <Modal
      visible={source != null}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent={Platform.OS === "android"}
      onRequestClose={onCancel}
    >
      {/* Android Modals sit outside the app GH root — wrap content so pan/pinch work. */}
      <GestureHandlerRootView style={styles.flex}>
        <View
          style={[
            styles.root,
            {
              paddingTop: insets.top + 8,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          <View style={styles.toolbar}>
            <Pressable
              onPress={onCancel}
              disabled={busy}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text
                style={[styles.toolbarAction, busy && styles.toolbarDisabled]}
              >
                Cancel
              </Text>
            </Pressable>
            <Text style={styles.title}>Move and scale</Text>
            <Pressable
              onPress={onUse}
              disabled={busy || cropDiameter <= 0}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.toolbarAction,
                  styles.toolbarPrimary,
                  (busy || cropDiameter <= 0) && styles.toolbarDisabled,
                ]}
              >
                {busy ? "…" : "Use"}
              </Text>
            </Pressable>
          </View>

          <View
            style={styles.stage}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setLayout({ width, height });
            }}
          >
            {source && imageBase ? (
              <GestureDetector gesture={composed}>
                <Animated.View
                  collapsable={false}
                  style={[
                    styles.imageWrap,
                    {
                      left: imageBase.left,
                      top: imageBase.top,
                      width: imageBase.width,
                      height: imageBase.height,
                    },
                    transformStyle,
                  ]}
                >
                  <Image
                    source={{ uri: source.uri }}
                    style={{
                      width: imageBase.width,
                      height: imageBase.height,
                    }}
                    resizeMode="stretch"
                  />
                </Animated.View>
              </GestureDetector>
            ) : null}

            {dimPath ? (
              <Svg
                width={layout.width}
                height={layout.height}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              >
                <Path
                  d={dimPath}
                  fill="rgba(0,0,0,0.62)"
                  fillRule="evenodd"
                />
                <Circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  stroke="rgba(255,255,255,0.95)"
                  strokeWidth={2}
                  fill="transparent"
                />
              </Svg>
            ) : null}

            {busy ? (
              <View style={styles.busy} pointerEvents="none">
                <ActivityIndicator color="#fff" />
              </View>
            ) : null}
          </View>

          <Text style={styles.hint}>
            Drag to reposition · pinch to zoom · circle matches your avatar
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: "#0b0f17",
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  title: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "600",
  },
  toolbarAction: {
    color: "#e2e8f0",
    fontSize: 16,
    fontWeight: "500",
    minWidth: 64,
  },
  toolbarPrimary: {
    color: "#60a5fa",
    fontWeight: "700",
    textAlign: "right",
  },
  toolbarDisabled: {
    opacity: 0.45,
  },
  stage: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#111827",
  },
  imageWrap: {
    position: "absolute",
  },
  hint: {
    color: "rgba(248,250,252,0.7)",
    fontSize: 13,
    textAlign: "center",
    marginTop: 12,
    paddingHorizontal: 20,
  },
  error: {
    color: "#fca5a5",
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 20,
  },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
});
