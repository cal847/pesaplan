import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import type { TransactionImportStatus } from '@/stores/transaction-import-store';

type Props = {
  status: TransactionImportStatus;
  imported: number;
  total: number;
  onComplete: () => void;
};

export function TransactionImportStatusView({
  status,
  imported,
  total,
  onComplete,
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
          <Ionicons name="alert-circle-outline" size={30} color="#B42318" />
        ) : (
          <>
            <Animated.View style={[styles.iconContent, spinnerStyle]}>
              <ActivityIndicator size="large" color="#5B45B4" />
            </Animated.View>
            <Animated.View style={[styles.iconContent, checkStyle]}>
              <Ionicons name="checkmark" size={31} color="#FFFFFF" />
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
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 3,
    borderColor: '#DED9EE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconFrameComplete: {
    borderColor: '#22A447',
  },
  successBackground: {
    borderRadius: 29,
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
    marginTop: 12,
  },
  successText: {
    color: '#20883D',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
  },
  errorText: {
    color: '#8F2727',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
});
