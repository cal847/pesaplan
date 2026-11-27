import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';

import { formatKsh } from '@/lib/sms/money';
import { AddBudgetCard } from './add-budget-card';
import type { BudgetItem } from './budget-data';
import { getBudgetCardTheme } from './budget-theme';
import { JiggableHeader } from './jiggable-header';
import { JiggleCard } from './jiggle-card';
import { getBudgetIcon } from './budget-icons';

type Props = {
  title: string;
  total: string;
  items: BudgetItem[];
  editMode: boolean;
  index: number;
  onItemPress: (item: BudgetItem) => void;
  onItemDelete: (item: BudgetItem) => void;
  onAddPress: () => void;
  onTitlePress: () => void;
};

export function CategorySection({
  title,
  total,
  items,
  editMode,
  index,
  onItemPress,
  onItemDelete,
  onAddPress,
  onTitlePress,
}: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <JiggableHeader
          title={title}
          editMode={editMode}
          index={index}
          onPress={onTitlePress}
        />

        <Text style={styles.sectionTotal}>
          {total}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {items.map((item, itemIndex) => {
          const cardTheme = getBudgetCardTheme(
            title,
            item.backgroundColor,
            itemIndex
          );

          return (
            <JiggleCard
              key={item.id}
              icon={getBudgetIcon(item.icon)}
              name={item.name}
              amount={formatKsh(item.amountCents)}
              dueDate={item.dueDate}
              cardTheme={cardTheme}
              editMode={editMode}
              index={itemIndex}
              onPress={() => onItemPress(item)}
              onDelete={() => onItemDelete(item)}
            />
          );
        })}

        {editMode && (
          <AddBudgetCard onPress={onAddPress} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTotal: {
    fontWeight: '600',
    fontSize: 13,
    color: '#333333',
  },
});