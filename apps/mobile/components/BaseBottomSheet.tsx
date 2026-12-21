import React, { useState } from "react";
import {
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ModalBackdrop } from "./ModalBackdrop";
import { Actionsheet, useTokenColor } from "./ui/gluestack";
import { Text } from "./ui/layout";
import { useColorMode } from "../providers/ColorModeProvider";

export type BaseBottomSheetItem = {
  key: string;
  label: string;
  /** Secondary line under the label (chooser / options). */
  subtitle?: string;
  /** Leading Ionicons glyph (chooser). */
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  isDisabled?: boolean;
  /** Renders the label in a destructive (danger) color */
  destructive?: boolean;
  /** Options variant: show selected check / radio fill. */
  selected?: boolean;
};

export type BaseBottomSheetSegment = {
  key: string;
  label: string;
};

export type BaseBottomSheetVariant = "menu" | "chooser" | "options";

type BaseBottomSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Optional helper under the title (e.g. what a snooze still allows). */
  subtitle?: string;
  /**
   * Visual pattern:
   * - menu: compact action rows (default)
   * - chooser: card rows with icon / subtitle / chevron
   * - options: single-select style rows with check
   */
  variant?: BaseBottomSheetVariant;
  /** Convenience list of action rows. Ignored when `children` is provided. */
  items?: BaseBottomSheetItem[];
  /** Custom sheet body. Prefer this for non-menu content. */
  children?: React.ReactNode;
  /** Segmented control under the header (Documents browser, etc.). */
  segments?: BaseBottomSheetSegment[];
  selectedSegment?: string;
  onSegmentChange?: (key: string) => void;
  /** Sticky footer below the scroll body (primary CTA). */
  footer?: React.ReactNode;
  /** Max height for the scrollable body when using children/footer. */
  bodyMaxHeight?: number;
  cancelLabel?: string;
  /** Bottom Cancel/Close row. Default true for menu, false for chooser/options/custom. */
  showCancel?: boolean;
  /** Top-right X. Default true. */
  showClose?: boolean;
  /** Close the sheet after an item `onPress` (default true). */
  closeOnItemPress?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

function pressedWash(mode: "light" | "dark") {
  return mode === "dark" ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.04)";
}

function BaseBottomSheetItemRow({
  label,
  subtitle,
  icon,
  onPress,
  isDisabled,
  destructive,
  selected,
  variant,
}: Omit<BaseBottomSheetItem, "key"> & { variant: BaseBottomSheetVariant }) {
  const defaultFg = useTokenColor("text", "textDark");
  const mutedFg = useTokenColor("textMuted", "textMutedDark");
  const dangerFg = useTokenColor("red.600", "red.300");
  const primary = useTokenColor("primary.500", "primary.400");
  const surface = useTokenColor("surface", "surfaceDark");
  const border = useTokenColor("cardBorder", "cardBorderDark");
  const { colorMode } = useColorMode();
  const [pressed, setPressed] = useState(false);

  if (variant === "chooser") {
    return (
      <Pressable
        onPress={onPress}
        disabled={isDisabled}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[
          styles.chooserRow,
          {
            backgroundColor: pressed
              ? pressedWash(colorMode)
              : surface,
            borderColor: border,
            opacity: isDisabled ? 0.5 : 1,
          },
        ]}
      >
        {icon ? (
          <View
            style={[
              styles.chooserIconWrap,
              { backgroundColor: pressedWash(colorMode) },
            ]}
          >
            <Ionicons name={icon} size={20} color={primary} />
          </View>
        ) : null}
        <View style={styles.chooserTextWrap}>
          <Text
            style={[
              styles.chooserTitle,
              { color: destructive ? dangerFg : defaultFg },
            ]}
          >
            {label}
          </Text>
          {subtitle ? (
            <Text style={[styles.chooserSubtitle, { color: mutedFg }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={mutedFg} />
      </Pressable>
    );
  }

  if (variant === "options") {
    return (
      <Pressable
        onPress={onPress}
        disabled={isDisabled}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[
          styles.optionsRow,
          {
            backgroundColor: pressed ? pressedWash(colorMode) : "transparent",
            opacity: isDisabled ? 0.5 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.radioOuter,
            {
              borderColor: selected ? primary : border,
            },
          ]}
        >
          {selected ? (
            <View style={[styles.radioInner, { backgroundColor: primary }]} />
          ) : null}
        </View>
        <View style={styles.chooserTextWrap}>
          <Text
            style={[
              styles.optionsTitle,
              { color: destructive ? dangerFg : defaultFg },
            ]}
          >
            {label}
          </Text>
          {subtitle ? (
            <Text style={[styles.chooserSubtitle, { color: mutedFg }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  }

  return (
    <Actionsheet.Item
      onPress={onPress}
      isDisabled={isDisabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        styles.menuItem,
        pressed ? { backgroundColor: pressedWash(colorMode) } : null,
      ]}
    >
      <Actionsheet.ItemText
        style={[
          styles.menuItemText,
          { color: destructive ? dangerFg : defaultFg },
        ]}
      >
        {label}
      </Actionsheet.ItemText>
    </Actionsheet.Item>
  );
}

/**
 * Mobile bottom sheet (Gluestack Actionsheet).
 * Use `variant` + `items` for menus/choosers/options, or `children` for custom browsers.
 */
export function BaseBottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  variant = "menu",
  items,
  children,
  segments,
  selectedSegment,
  onSegmentChange,
  footer,
  bodyMaxHeight,
  cancelLabel = "Cancel",
  showCancel,
  showClose = true,
  closeOnItemPress = true,
  contentStyle,
}: BaseBottomSheetProps) {
  const titleColor = useTokenColor("text", "textDark");
  const mutedColor = useTokenColor("textMuted", "textMutedDark");
  const surface = useTokenColor("surface", "surfaceDark");
  const border = useTokenColor("cardBorder", "cardBorderDark");
  const segmentTrack = useTokenColor("bgMuted", "bgMutedDark");
  const cancelFg = mutedColor;
  const { colorMode } = useColorMode();
  const insets = useSafeAreaInsets();
  const [cancelPressed, setCancelPressed] = useState(false);
  const sheetBottomPad = Math.max(insets.bottom, 12) + 8;
  const windowHeight = Dimensions.get("window").height;
  const reservedChrome =
    72 + (title || subtitle ? 68 : 0) + (footer ? 76 : 0) + sheetBottomPad;
  const scrollMaxHeight =
    bodyMaxHeight ??
    Math.max(240, Math.round(windowHeight * 0.88 - reservedChrome));

  const resolvedShowCancel =
    showCancel ?? (variant === "menu" && !children && !footer);

  const handleItemPress = (item: BaseBottomSheetItem) => {
    item.onPress();
    if (closeOnItemPress) onClose();
  };

  const body = children ? (
    <View style={[styles.bodyScroll, { maxHeight: scrollMaxHeight }]}>
      <ScrollView
        style={[styles.bodyScrollInner, { maxHeight: scrollMaxHeight }]}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  ) : (
    <View
      style={[
        styles.itemsWrap,
        variant === "chooser" ? styles.chooserWrap : null,
        variant === "options" ? styles.optionsWrap : null,
      ]}
    >
      {items?.map((item) => (
        <BaseBottomSheetItemRow
          key={item.key}
          label={item.label}
          subtitle={item.subtitle}
          icon={item.icon}
          isDisabled={item.isDisabled}
          destructive={item.destructive}
          selected={item.selected}
          variant={variant}
          onPress={() => handleItemPress(item)}
        />
      ))}
    </View>
  );

  return (
    <Actionsheet isOpen={isOpen} onClose={onClose} useRNModal>
      <ModalBackdrop onPress={onClose} />
      <Actionsheet.Content
        style={[
          styles.content,
          { backgroundColor: surface, paddingBottom: sheetBottomPad },
          contentStyle,
        ]}
      >
        <Actionsheet.DragIndicatorWrapper style={styles.indicatorWrap}>
          <Actionsheet.DragIndicator style={styles.indicator} />
        </Actionsheet.DragIndicatorWrapper>

        {(title || showClose) && (
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              {title ? (
                <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
              ) : null}
              {subtitle ? (
                <Text style={[styles.subtitle, { color: mutedColor }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {showClose ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  styles.closeBtn,
                  {
                    backgroundColor: pressed
                      ? pressedWash(colorMode)
                      : "transparent",
                  },
                ]}
              >
                <Ionicons name="close" size={22} color={mutedColor} />
              </Pressable>
            ) : null}
          </View>
        )}

        {segments && segments.length > 0 ? (
          <View style={[styles.segmentTrack, { backgroundColor: segmentTrack }]}>
            {segments.map((segment) => {
              const selected = segment.key === selectedSegment;
              return (
                <Pressable
                  key={segment.key}
                  onPress={() => onSegmentChange?.(segment.key)}
                  style={[
                    styles.segmentItem,
                    selected
                      ? {
                          backgroundColor: surface,
                          shadowColor: "#000",
                          shadowOpacity: colorMode === "dark" ? 0.35 : 0.08,
                          shadowRadius: 4,
                          shadowOffset: { width: 0, height: 1 },
                          elevation: 2,
                        }
                      : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: selected ? titleColor : mutedColor },
                      selected ? styles.segmentLabelSelected : null,
                    ]}
                    numberOfLines={1}
                  >
                    {segment.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {body}

        {footer ? <View style={styles.footer}>{footer}</View> : null}

        {resolvedShowCancel ? (
          <Actionsheet.Item
            onPress={onClose}
            onPressIn={() => setCancelPressed(true)}
            onPressOut={() => setCancelPressed(false)}
            style={[
              styles.menuItem,
              cancelPressed
                ? { backgroundColor: pressedWash(colorMode) }
                : null,
              { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
            ]}
          >
            <Actionsheet.ItemText style={[styles.menuItemText, { color: cancelFg }]}>
              {cancelLabel}
            </Actionsheet.ItemText>
          </Actionsheet.Item>
        ) : null}
      </Actionsheet.Content>
    </Actionsheet>
  );
}

BaseBottomSheet.Item = function LegacyItem(
  props: Omit<BaseBottomSheetItem, "key">,
) {
  return <BaseBottomSheetItemRow {...props} variant="menu" />;
};

const styles = StyleSheet.create({
  content: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 6,
    maxHeight: "88%",
    overflow: "hidden",
  },
  indicatorWrap: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 6,
  },
  indicator: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(128,128,128,0.4)",
  },
  headerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "left",
    letterSpacing: -0.2,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "left",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -2,
  },
  segmentTrack: {
    marginHorizontal: 20,
    marginBottom: 12,
    marginTop: 4,
    padding: 4,
    borderRadius: 14,
    flexDirection: "row",
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  segmentLabelSelected: {
    fontWeight: "700",
  },
  bodyScroll: {
    width: "100%",
    flexGrow: 0,
    flexShrink: 1,
    alignSelf: "stretch",
    overflow: "hidden",
  },
  bodyScrollInner: {
    width: "100%",
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
  },
  itemsWrap: {
    width: "100%",
  },
  chooserWrap: {
    paddingHorizontal: 20,
    gap: 10,
    paddingBottom: 4,
  },
  optionsWrap: {
    paddingHorizontal: 8,
    paddingBottom: 4,
  },
  menuItem: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: "500",
    textAlign: "left",
  },
  chooserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chooserIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  chooserTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  chooserTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  chooserSubtitle: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
  },
  optionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  optionsTitle: {
    fontSize: 16,
    fontWeight: "500",
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  footer: {
    width: "100%",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 4,
  },
});
