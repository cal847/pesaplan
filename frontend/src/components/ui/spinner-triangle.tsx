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

const POINTS = [
  { x: 0, y: -RADIUS },
  { x: RADIUS * 0.86, y: RADIUS * 0.5 },
  { x: -RADIUS * 0.86, y: RADIUS * 0.5 },
];

// --- V1: Rotate positions (like your video) ---
function TriangleDotV1({ index, progress }: { index: number; progress: any }) {
  const style = useAnimatedStyle(() => {
    const total = progress.value * 3;
    const step = Math.floor(total) % 3;
    const t = total - Math.floor(total);
    const eased = t * t * (3 - 2 * t);

    const from = POINTS[(index + step) % 3];
    const to = POINTS[(index + step + 1) % 3];

    const x = from.x + (to.x - from.x) * eased;
    const y = from.y + (to.y - from.y) * eased;
    const opacity = Math.max(0.35, 1 - Math.abs(t - 0.5) * 0.9);

    return {
      transform: [{ translateX: x }, { translateY: y }, { scale: 1 - Math.abs(t - 0.5) * 0.3 }],
      opacity,
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export function SpinnerTriangleV1() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 2000, easing: Easing.linear }),
      -1,
      false
    );
  }, [progress]);
  return (
    <View style={styles.container}>
      <TriangleDotV1 index={0} progress={progress} />
      <TriangleDotV1 index={1} progress={progress} />
      <TriangleDotV1 index={2} progress={progress} />
    </View>
  );
}

// --- V2: Staggered Pulse in place (stays triangle, dots pulse one by one) ---
function TriangleDotV2({ index, progress }: { index: number; progress: any }) {
  const style = useAnimatedStyle(() => {
    // Each dot pulses 120deg out of phase
    const phase = (progress.value + index / 3) % 1;
    const pulse = Math.sin(phase * Math.PI * 2);
    const scale = 0.6 + (pulse + 1) * 0.35; // 0.6 -> 1.3

    return {
      transform: [{ translateX: POINTS[index].x }, { translateY: POINTS[index].y }, { scale }],
      opacity: 0.45 + (pulse + 1) * 0.27,
      backgroundColor: pulse > 0.7 ? PRIMARY : FADED,
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export function SpinnerTriangleV2() {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.linear }),
      -1,
      false
    );
  }, [progress]);
  return (
    <View style={styles.container}>
      <TriangleDotV2 index={0} progress={progress} />
      <TriangleDotV2 index={1} progress={progress} />
      <TriangleDotV2 index={2} progress={progress} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: PRIMARY,
  },
});