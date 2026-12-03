import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { AddGoalModal, GoalFormData } from '@/components/goals/add-goal-modal';
import { Text } from '@/components/app-text';
import { PAGE_BACKGROUND } from '@/constants/colors';
import { addGoal, completeGoal, formatGoalCountdown, Goal, loadGoals } from '@/lib/db/goals';
import { getDb } from '@/lib/db/database';
import { errorName, logger } from '@/lib/logging/logger';
import { kshToCents, formatKsh } from '@/lib/sms/money';

export default function GoalsScreen() {
  const router = useRouter();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [addingGoal, setAddingGoal] = useState(false);
  const [completing, setCompleting] = useState<Record<string, boolean>>({});

  const reload = useCallback(async () => {
    setGoals(await loadGoals(await getDb()));
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch((error) => {
        logger.error('goals.load.failed', { errorName: errorName(error) });
        Alert.alert('Unable to load goals', 'Please try opening the goals screen again.');
      });
    }, [reload])
  );

  async function saveGoal(data: GoalFormData): Promise<boolean> {
    try {
      await addGoal(await getDb(), {
        title: data.title,
        amountCents: kshToCents(data.amount),
        deadline: data.deadline,
        priority: data.priority,
      });
    } catch (error) {
      logger.error('goals.save.failed', { errorName: errorName(error) });
      Alert.alert('Unable to add goal', "Your goal couldn't be saved. Please try again.");
      return false;
    }

    try {
      await reload();
    } catch (error) {
      logger.error('goals.refresh.failed_after_save', { errorName: errorName(error) });
      Alert.alert('Goal saved', "Your goal was saved, but the list couldn't refresh.");
    }
    return true;
  }

  async function crossGoal(id: string) {
    if (completing[id]) return;
    setCompleting((previous) => ({ ...previous, [id]: true }));

    try {
      await completeGoal(await getDb(), id);
    } catch (error) {
      logger.error('goals.complete.failed', { errorName: errorName(error) });
      setCompleting((previous) => ({ ...previous, [id]: false }));
      Alert.alert('Unable to complete goal', "Your goal couldn't be updated. Please try again.");
      return;
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 500));
    try {
      await reload();
      setCompleting((previous) => ({ ...previous, [id]: false }));
    } catch (error) {
      logger.error('goals.refresh.failed_after_completion', { errorName: errorName(error) });
      Alert.alert('Goal completed', "The goal was updated, but the list couldn't refresh.");
    }
  }

  const topGoals = (goals ?? []).filter((goal) => goal.priority && !completing[goal.id]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/home');
            }
          }}
        >
          <Ionicons name="chevron-back" size={22} color="#1A1A1A" />
        </TouchableOpacity>

        <Text variant="heading" style={styles.title}>My Goals</Text>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <LinearGradient
          colors={['#C98DE8', '#7B3FE0']}
          style={styles.topGoalsCard}
        >
          <View style={styles.topGoalsHeader}>
            <Ionicons name="trophy-outline" size={18} color="#FFFFFF" />
            <Text variant="heading" style={styles.topGoalsTitle}>Your Top Goals</Text>
          </View>

          {goals === null ? (
            <Text style={styles.bulletText}>Loading goals...</Text>
          ) : topGoals.length === 0 ? (
            <Text style={styles.bulletText}>No Top Goals Added</Text>
          ) : topGoals.map((goal) => (
            <View key={goal.id} style={styles.bulletRow}>
              <View style={styles.bullet} />
              <Text style={styles.bulletText}>{goal.title}</Text>
            </View>
          ))}
        </LinearGradient>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionCard}
            activeOpacity={0.85}
            onPress={() => setAddingGoal(true)}
          >
            <Text style={styles.actionLabel}>Add A New Goal</Text>

            <View style={[styles.actionCircle, { backgroundColor: '#C98DE8' }]}>
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionCard}
            activeOpacity={0.85}
            onPress={() => undefined}
          >
            <Text style={styles.actionLabel}>Top Up For a Specific Goal</Text>

            <View style={[styles.actionCircle, { backgroundColor: '#5FBF6F' }]}>
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.currentGoalsCard}>
          <Text variant="heading" style={styles.currentGoalsTitle}>Current Goals</Text>

          <View style={styles.goalList}>
            {goals === null ? (
              <Text style={styles.emptyGoals}>Loading goals...</Text>
            ) : goals.length === 0 ? (
              <Text style={styles.emptyGoals}>No Goals added</Text>
            ) : goals.map((goal, index) => (
              <GoalCheckRow
                key={goal.id}
                goal={goal}
                checked={!!completing[goal.id]}
                onPress={() => void crossGoal(goal.id)}
                isLast={index === goals.length - 1}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <AddGoalModal
        visible={addingGoal}
        onClose={() => setAddingGoal(false)}
        onSubmit={saveGoal}
      />
    </SafeAreaView>
  );
}

function GoalCheckRow({
  goal,
  checked,
  onPress,
  isLast,
}: {
  goal: Goal;
  checked: boolean;
  onPress: () => void;
  isLast: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.checkRow, !isLast && styles.checkRowDivider]}
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      disabled={checked}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
      </View>

      <View style={styles.goalDetails}>
        <Text style={[styles.checkLabel, checked && styles.completedLabel]}>{goal.title}</Text>
        <View style={styles.goalMetadata}>
          <Text style={styles.goalMetaText}>{formatKsh(goal.amountCents)}</Text>
          <Text style={styles.goalMetaText}>{formatGoalCountdown(goal.deadline)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: PAGE_BACKGROUND,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontSize: 20,
    color: '#1A1A1A',
  },
  headerSpacer: {
    width: 22,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 100,
    gap: 12,
  },
  topGoalsCard: {
    marginTop: 10,
    width: '105%',
    minHeight: 200,
    borderRadius: 16,
    padding: 16,
    alignSelf: 'center',
    alignItems: 'center',
  },
  topGoalsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  topGoalsTitle: {
    color: '#FFFFFF',
    fontSize: 20,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  bulletText: {
    color: '#FFFFFF',
    fontSize: 14,
    flex: 1,
    alignSelf: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 120,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    color: '#1A1A1A',
  },
  actionCircle: {
    width: 50,
    height: 50,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  currentGoalsCard: {
    width: '105%',
    alignSelf: 'center',
    backgroundColor: '#D8EFD8',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  currentGoalsTitle: {
    fontSize: 17,
    textAlign: 'center',
    color: '#021f02',
    paddingTop: 5,
  },
  goalList: {
    width: '100%',
  },
  emptyGoals: {
    paddingVertical: 18,
    textAlign: 'center',
    fontSize: 13,
    color: '#385338',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  checkRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#C9CFC9',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#5FA85F',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: '#5FA85F',
    borderColor: '#5FA85F',
  },
  goalDetails: {
    flex: 1,
  },
  checkLabel: {
    fontSize: 13,
    color: '#1A1A1A',
  },
  completedLabel: {
    textDecorationLine: 'line-through',
    color: '#777',
  },
  goalMetadata: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  goalMetaText: {
    fontSize: 11,
    color: '#5B6C5B',
  },
});
