import { AddBillCard, BillCard } from '@/components/home/bill-card';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

export type Bill = {
  id: string;
  bill_name: string;
  amount: number;
  days_remaining: number;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  backgroundColor: string;
};

type Props = {
  bills: Bill[];
  hasBudget: boolean;
  onAddBill: () => void;
};

type CarouselItem = { kind: 'bill'; bill: Bill } | { kind: 'add' };

const CARD_WIDTH = 140;
const CARD_GAP = 6;
const ITEM_WIDTH = CARD_WIDTH + CARD_GAP;
const PADDING_LEFT = 4;

export function BillsCarousel({ bills, hasBudget, onAddBill }: Props) {
  const { width } = useWindowDimensions();
  const displayedBills = bills
    .filter((bill) => bill.days_remaining < 0 || bill.days_remaining <= 30)
    .sort((a, b) => a.days_remaining - b.days_remaining);
  const showAddCard = !hasBudget || displayedBills.length === 0;
  const items: CarouselItem[] = [
    ...displayedBills.map((bill) => ({ kind: 'bill' as const, bill })),
    ...(showAddCard ? [{ kind: 'add' as const }] : []),
  ];

  const scrollX = useSharedValue(0);
  const viewportWidth = width - 32;

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  return (
    <Animated.FlatList<CarouselItem>
      data={items}
      horizontal
      showsHorizontalScrollIndicator={false}
      bounces={false}
      overScrollMode="never"
      alwaysBounceHorizontal={false}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      contentContainerStyle={styles.listContent}
      keyExtractor={(item) => item.kind === 'bill' ? item.bill.id : 'add-bill'}
      renderItem={({ item, index }) => item.kind === 'bill' ? (
        <CarouselCard
          item={item.bill}
          index={index}
          scrollX={scrollX}
          totalItems={items.length}
          viewportWidth={viewportWidth}
        />
      ) : (
        <View style={styles.cardWrapper}>
          <AddBillCard onPress={onAddBill} />
        </View>
      )}
    />
  );
}

function CarouselCard({
  item,
  index,
  scrollX,
  totalItems,
  viewportWidth,
}: {
  item: Bill;
  index: number;
  scrollX: SharedValue<number>;
  totalItems: number;
  viewportWidth: number;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    if (totalItems <= 2) {
      return {
        transform: [{ scale: 1 }],
      };
    }

    const focusedPosition =
      PADDING_LEFT + index * ITEM_WIDTH + CARD_WIDTH / 2;
    const distance = Math.abs(scrollX.value + viewportWidth / 2 - focusedPosition);
    const scale = interpolate(
      distance,
      [0, ITEM_WIDTH, ITEM_WIDTH * 2],
      [1, 0.95, 0.9],
      Extrapolation.CLAMP
    );

    return {
      transform: [{ scale }],
    };
  });

  return (
    <Animated.View style={[styles.cardWrapper, animatedStyle]}>
      <BillCard
        name={item.bill_name}
        amount={item.amount}
        daysLeft={item.days_remaining}
        icon={item.icon}
        iconColor={item.iconColor}
        backgroundColor={item.backgroundColor}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingLeft: PADDING_LEFT,
    paddingRight: PADDING_LEFT,
  },

  cardWrapper: {
    width: CARD_WIDTH,
    height: 75,
    marginRight: CARD_GAP,
  },
});