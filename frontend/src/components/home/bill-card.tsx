import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView, BlurView } from 'expo-blur';
import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Color } from '../ui/color-pallete';

type Props = {
  name: string;
  amount: number;
  daysLeft: number;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  backgroundColor: string;
};

export function BillCard({ name, amount, daysLeft, icon, iconColor, backgroundColor }: Props) {
  const blurTarget = useRef<ComponentRef<typeof View> | null>(null);

  return (
    <View style={[styles.card, { borderColor: backgroundColor }]}>
      <BlurTargetView ref={blurTarget} style={StyleSheet.absoluteFill}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff' }]} />
        {/* <View style={styles.backdropGlow} /> */}
      </BlurTargetView>
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={45}
        tint="light"
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.content}>
        <View style={styles.header}>
          <Ionicons name={icon} size={16} color={iconColor} />
          <Text style={[styles.name, { color: iconColor }]}>{name}</Text>
        </View>
        <Text style={styles.amount}>Ksh {amount.toFixed(2)}</Text>
        <Text style={[styles.daysLeft, daysLeft < 0 && styles.daysOverdue]}>
          {daysLeft < 0
            ? `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'Day' : 'Days'} Overdue`
            : `${daysLeft} ${daysLeft === 1 ? 'Day' : 'Days'} Left`}
        </Text>
      </View>
    </View>
  );
}

export function AddBillCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add a bill in Budget"
      onPress={onPress}
      style={({ pressed }) => [styles.addCard, pressed && styles.addCardPressed]}
    >
      <View style={styles.addIcon}>
        <Ionicons name="add" size={30} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    minHeight: 80,
    overflow: 'hidden',
  },
  // backdropGlow: {
  //   position: 'absolute',
  //   top: -34,
  //   right: -24,
  //   width: 90,
  //   height: 90,
  //   borderRadius: 45,
  //   backgroundColor: 'rgba(255,255,255,0.7)',
  // },
  content: {
    flex: 1,
    padding: 9,
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingBottom: 3
  },
  name: {
    fontWeight: '700',
    fontSize: 12,
    flexShrink: 1,
  },
  amount: {
    fontSize: 13,
    color: '#333333',
    fontWeight: '600',
  },
  daysLeft: {
    fontSize: 11,
    color: '#555555',
    paddingTop: 2
  },
  daysOverdue: {
    color: Color.red[500],
  },
  addCard: {
    flex: 1,
    minHeight: 80,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#5c3bc8a2',
    backgroundColor: '#F6F4FF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  addCardPressed: {
    opacity: 0.78
  },
  addIcon: {
    width: 40,
    height: 40,
    borderRadius: 30,
    backgroundColor: '#5c3bc892',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  addTitle: { color: '#34229B', fontSize: 12, fontWeight: '700' },
  addHint: { color: '#777382', fontSize: 9, marginTop: 1 },
});