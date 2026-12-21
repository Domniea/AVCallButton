import React, {
  createContext,
  useContext,
  useRef,
  type PropsWithChildren,
  type RefObject,
} from "react";
import { StyleSheet, type View } from "react-native";
import { BlurTargetView } from "expo-blur";

const BlurTargetContext = createContext<RefObject<View | null> | null>(null);

/** App-root target so Android BlurViews can sample the screen behind overlays. */
export function BlurTargetProvider({ children }: PropsWithChildren) {
  const targetRef = useRef<View | null>(null);

  return (
    <BlurTargetContext.Provider value={targetRef}>
      <BlurTargetView ref={targetRef} style={styles.root}>
        {children}
      </BlurTargetView>
    </BlurTargetContext.Provider>
  );
}

export function useBlurTarget() {
  return useContext(BlurTargetContext);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
