import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { BudgetIcon } from '@/lib/db/budget';
import type { BudgetCardTheme } from './budget-theme';

export function useJiggle(
  active: boolean,
  index: number,
  amplitude = 1.5
) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (active) {
      const direction = index % 2 === 0 ? 1 : -1;

      rotation.value = withRepeat(
        withSequence(
          withTiming(amplitude * direction, {
            duration: 120,
          }),
          withTiming(-amplitude * direction, {
            duration: 120,
          })
        ),
        -1,
        true
      );
    } else {
      cancelAnimation(rotation);
      rotation.value = withTiming(0, {
        duration: 100,
      });
    }
  }, [active, index, amplitude, rotation]);

  return useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
}

type CardProps = {
  icon: BudgetIcon;
  name: string;
  amount: string;
  // dueDate?: string | null;
  cardTheme: BudgetCardTheme;
  editMode: boolean;
  index: number;
  onPress: () => void;
  onDelete: () => void;
};

export function JiggleCard({
  icon,
  name,
  amount,
  // dueDate,
  cardTheme,
  editMode,
  index,
  onPress,
  onDelete,
}: CardProps) {
  const animatedStyle = useJiggle(editMode, index);

  const editProgress = useSharedValue(
    editMode ? 1 : 0
  );

  useEffect(() => {
    editProgress.value = withTiming(
      editMode ? 1 : 0,
      {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      }
    );
  }, [editMode, editProgress]);

  const animatedContentStyle = useAnimatedStyle(() => ({
    paddingTop: interpolate(
      editProgress.value,
      [0, 1],
      [12, 34]
    ),
    paddingBottom: interpolate(
      editProgress.value,
      [0, 1],
      [10, 10]
    ),
    paddingHorizontal: interpolate(
      editProgress.value,
      [0, 1],
      [0, 10]
    ),
    gap: interpolate(
      editProgress.value,
      [0, 1],
      [18, 10]
    ),
  }));

  // const formattedDueDate = dueDate ? formatDueDate(dueDate) : null;

  return (
    <Animated.View style={animatedStyle}>
      <View style={styles.cardWrapper}>
        <Pressable
          style={styles.card /*, formattedDueDate && styles.cardWithDueDate]}*/}
          onPress={editMode ? onPress : undefined}
          disabled={!editMode}
        >
          <LinearGradient
            colors={cardTheme.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.gradient}
          >
            <Animated.View
              style={[
                styles.cardContent,
                animatedContentStyle,
              ]}
            >
              <View style={styles.cardHeader}>
                <Ionicons
                  name={icon}
                  size={18}
                  color="#0F172A"
                />

                <Text
                  style={styles.name}
                  numberOfLines={2}
                >
                  {name}
                </Text>
              </View>

              <Text
                style={styles.amount}
                numberOfLines={1}
              >
                {amount}
              </Text>
              {/* {formattedDueDate && (
                <Text style={styles.dueDate} numberOfLines={1}>
                  Due {formattedDueDate}
                </Text>
              )} */}

              {editMode && (
                <>
                  <Pressable
                    style={styles.deleteBadge}
                    onPress={onDelete}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={12}
                      color="#FFFFFF"
                    />
                  </Pressable>

                  <View style={styles.editBadge}>
                    <Ionicons
                      name="pencil"
                      size={10}
                      color="#FFFFFF"
                    />
                  </View>
                </>
              )}
            </Animated.View>
          </LinearGradient>
        </Pressable>

        <View
          style={[
            styles.outlineTopRight,
            {
              borderColor: cardTheme.outline,
            },
          ]}
        />

        <View
          style={[
            styles.outlineBottomLeft,
            {
              borderColor: cardTheme.outline,
            },
          ]}
        />
      </View>
    </Animated.View>
  );
}

function formatDueDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) return null;
  return date.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

type LimitProps = {
  amount: string;
  editMode: boolean;
  onPress: () => void;
};

export function JiggleLimit({
  amount,
  editMode,
  onPress,
}: LimitProps) {
  const animatedStyle = useJiggle(editMode, 1);

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        disabled={!editMode}
        hitSlop={10}
      >
        <Text style={styles.limitLabel}>
          Spending Limit:{' '}
          <Text style={styles.limitAmount}>
            {amount}
          </Text>
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cardWrapper: {
    width: 152,
    marginRight: 8,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
    minHeight: 108,
  },
  cardWithDueDate: {
    minHeight: 126,
  },
  gradient: {
    flex: 1,
    borderRadius: 16,
  },
  cardContent: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  name: {
    flex: 1,
    fontWeight: '700',
    fontSize: 13,
    lineHeight: 17,
    color: '#0F172A',
  },
  amount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F2937',
    paddingLeft: 10,
    paddingBottom: 9
  },
  dueDate: {
    fontSize: 10,
    color: '#4B5563',
    paddingLeft: 10,
    marginTop: 1,
  },
  deleteBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#B85C63',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 5,
  },
  editBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 5,
  },
  outlineTopRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 26,
    height: 26,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    borderTopRightRadius: 16,
    pointerEvents: 'none',
  },
  outlineBottomLeft: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 26,
    height: 26,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    borderBottomLeftRadius: 16,
    pointerEvents: 'none',
  },
  limitLabel: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: '#3c0854',
    marginHorizontal: 12,
  },
  limitAmount: {
    fontWeight: '600',
  },
});