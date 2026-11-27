import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/app-text';
import type { TransactionImportStatus } from '@/stores/transaction-import-store';
import { SpinnerOrbitV1, SpinnerOrbitV2 } from '../ui/spinner-orbit';
import { SpinnerTriangleV1, SpinnerTriangleV2 } from '../ui/spinner-triangle';

type Props = {
  status: TransactionImportStatus;
  imported: number;
  total: number;
  onComplete: () => void;
  spinner?: 'orbit-v1' | 'orbit-v2' | 'triangle-v1' | 'triangle-v2';
};

// Bolder checkmark with softer (rounded) corners
function BoldCheckmark() {
  return (
    <Svg width={34} height={34} viewBox="0 0 24 24" fill="none" style={{ alignSelf: 'center', marginBottom: 30 }}>
      <Path
        d="M4.5 12.5 L9.5 17.5 L19.5 7.5"
        stroke="#FFFFFF"
        strokeWidth={3.5} // bolder
        strokeLinecap="round" // softer ends
        strokeLinejoin="round" // softer corner in the middle
      />
    </Svg>
  );
}

export function TransactionImportStatusView({
  status,
  imported,
  total,
  onComplete,
  spinner = 'triangle-v1',
}: Props) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(status === 'complete' ? 1 : 0, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, status]);

  useEffect(() => {
    if (status !== 'complete' && status !== 'error') return;
    const timeout = setTimeout(onComplete, status === 'complete' ? 1200 : 3000);
    return () => clearTimeout(timeout);
  }, [onComplete, status]);

  const spinnerStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
  }));
  const successBackgroundStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.7 + progress.value * 0.3 }],
  }));

  if (status === 'idle') return null;

  const failed = status === 'error';

  const renderSpinner = () => {
    switch (spinner) {
      case 'orbit-v2':
        return <SpinnerOrbitV2 />;
      case 'triangle-v1':
        return <SpinnerTriangleV1 />;
      case 'triangle-v2':
        return <SpinnerTriangleV2 />;
      case 'orbit-v1':
      default:
        return <SpinnerOrbitV1 />;
    }
  };

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 0,
        max: total,
        now: Math.min(imported, total),
        text: failed
          ? 'Transaction import failed'
          : status === 'complete'
            ? 'All transactions imported'
            : `${Math.min(imported, total)} of ${total} transactions imported`,
      }}
      style={styles.container}>
      <View style={[styles.iconFrame, status === 'complete' && styles.iconFrameComplete]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.successBackground, successBackgroundStyle]} />
        {failed ? (
          <Ionicons name="alert-circle-outline" size={32} color="#B42318" />
        ) : (
          <>
            <Animated.View style={[styles.iconContent, spinnerStyle]}>
              {renderSpinner()}
            </Animated.View>
            <Animated.View style={[styles.iconContent, checkStyle]}>
              <BoldCheckmark />
            </Animated.View>
          </>
        )}
      </View>
      {status === 'importing' && (
        <Text style={styles.counter}>
          {Math.min(imported, total)}/{total} transactions imported
        </Text>
      )}
      {status === 'complete' && <Text style={styles.successText}>All transactions imported</Text>}
      {failed && <Text style={styles.errorText}>Couldn’t import transactions. You can try again later.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  iconFrame: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconFrameComplete: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 4,
    borderColor: '#22A447',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#22A447',

  },
  successBackground: {
    borderRadius: 32,
    backgroundColor: '#22A447',
  },
  iconContent: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    color: '#514B61',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12, // restored - you had it commented, text was touching the circle
  },
  successText: {
    color: '#20883D',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
    alignSelf: 'center',
  },
  errorText: {
    color: '#8F2727',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
});