import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

const DOT = 8;
const RADIUS = 14;
const PRIMARY = '#5B45B4';
const FADED = '#DED9EE';

// --- V1: Orbit + Collapse (like your video - collapses to 1 dot) ---
function OrbitDotV1({ index, progress }: { index: number; progress: any }) {
  const style = useAnimatedStyle(() => {
    const angle = progress.value * Math.PI * 2 + (index * Math.PI * 2) / 3;
    const x = Math.cos(angle) * RADIUS;
    const y = Math.sin(angle) * RADIUS;

    const collapse = Math.abs(Math.sin(progress.value * Math.PI));
    const finalX = x * (1 - collapse * 0.9);
    const finalY = y * (1 - collapse * 0.9);

    return {
      transform: [
        { translateX: finalX },
        { translateY: finalY },
        { scale: 1 - collapse * 0.4 },
      ],
      opacity: 0.5 + (1 - collapse) * 0.5,
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export function SpinnerOrbitV1() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
      -1,
      false
    );
  }, [progress]);
  return (
    <View style={styles.container}>
      <OrbitDotV1 index={0} progress={progress} />
      <OrbitDotV1 index={1} progress={progress} />
      <OrbitDotV1 index={2} progress={progress} />
    </View>
  );
}

// --- V2: Orbit with Trail (no collapse, dots fade behind) ---
function OrbitDotV2({ index, progress }: { index: number; progress: any }) {
  const style = useAnimatedStyle(() => {
    const angle = progress.value * Math.PI * 2 + (index * Math.PI * 2) / 3;
    const x = Math.cos(angle) * RADIUS;
    const y = Math.sin(angle) * RADIUS;

    // trailing fade: leader is solid purple, followers fade to #DED9EE
    const opacity = 1 - index * 0.28;

    return {
      transform: [{ translateX: x }, { translateY: y }],
      opacity,
    };
  });
  return (
    <Animated.View
      style={[
        styles.dot,
        style,
        { backgroundColor: index === 0 ? PRIMARY : FADED },
      ]}
    />
  );
}

export function SpinnerOrbitV2() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.linear }),
      -1,
      false
    );
  }, [progress]);
  return (
    <View style={styles.container}>
      <OrbitDotV2 index={0} progress={progress} />
      <OrbitDotV2 index={1} progress={progress} />
      <OrbitDotV2 index={2} progress={progress} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: PRIMARY,
  },
});