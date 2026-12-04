import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { getBudgetIcon } from '@/components/budget/budget-icons';
import { formatKsh } from '@/lib/sms/money';
import { Color } from '../ui/color-pallete';

type Props = {
  name: string;
  category: string;
  dueDate: string;
  amountCents: number;
  icon: string;
  backgroundColor: string;
};

function formatDueDate(value: string): { date: string; status: string; overdue: boolean } {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dueUtc = Date.UTC(year, month - 1, day);
  const days = Math.round((dueUtc - todayUtc) / 86_400_000);
  const status =
    days < 0 ? `${Math.abs(days)} ${Math.abs(days) === 1 ? 'Day' : 'Days'} Overdue` :
    days === 0 ? 'Due today' :
    `Due in ${days} ${days === 1 ? 'day' : 'days'}`;

  return {
    date: date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }),
    status,
    overdue: days < 0,
  };
}

export function SubscriptionRow({
  name,
  category,
  dueDate,
  amountCents,
  icon,
  backgroundColor,
}: Props) {
  const due = formatDueDate(dueDate);

  return (
    <View style={styles.row}>
      <View style={[styles.iconWrap, { backgroundColor: "transparent" }]}>
        <Ionicons name={getBudgetIcon(icon)} size={20} color="#29243A" />
      </View>
      <View style={styles.details}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.category} numberOfLines={1}>{category}</Text>
        <Text style={styles.dueDate}>{due.date}</Text>
        <Text style={[styles.dueStatus, due.overdue && styles.overdue]}>{due.status}</Text>
      </View>
      <Text style={styles.amount}>{formatKsh(amountCents)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  iconWrap: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1 },
  name: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  category: { fontSize: 11, color: '#77718A', marginTop: 2 },
  dueDate: { fontSize: 11, color: '#5140A8', marginTop: 4 },
  dueStatus: { fontSize: 11, color: '#77718A', marginTop: 2 },
  overdue: { color: Color.red[500] },
  amount: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
});