import { Color } from '@/components/ui/color-pallete';

export type BudgetCardTheme = {
  color: string;
  gradient: [string, string];
  outline: string;
};

export type BudgetCategoryTheme = {
  defaultColor: string;
  colors: string[];
  cards: BudgetCardTheme[];
};

const greenCard = (
  color: string,
  dark: string,
  light: string
): BudgetCardTheme => ({
  color,
  gradient: [dark, light],
  outline: 'rgba(22, 163, 74, 0.5)',
});

const blueCard = (
  color: string,
  dark: string,
  light: string
): BudgetCardTheme => ({
  color,
  gradient: [dark, light],
  outline: 'rgba(37, 99, 235, 0.5)',
});

const purpleCard = (
  color: string,
  dark: string,
  light: string
): BudgetCardTheme => ({
  color,
  gradient: [dark, light],
  outline: 'rgba(147, 51, 234, 0.5)',
});

const roseCard = (
  color: string,
  dark: string,
  light: string
): BudgetCardTheme => ({
  color,
  gradient: [dark, light],
  outline: 'rgba(190, 18, 60, 0.50)',
});

export const BUDGET_CATEGORY_THEMES: Record<
  string,
  BudgetCategoryTheme
> = {
  Income: {
    defaultColor: Color.green[500],
    colors: [
      Color.green[300],
      Color.green[400],
      Color.green[500],
      Color.emerald[400],
      Color.emerald[500],
      Color.teal[400],
      Color.teal[500],
    ],
    cards: [
      greenCard(
        Color.green[500],
        Color.green[300],
        Color.green[100]
      ),
      greenCard(
        Color.emerald[500],
        Color.emerald[300],
        Color.emerald[100]
      ),
      greenCard(
        Color.teal[500],
        Color.teal[300],
        Color.teal[100]
      ),
    ],
  },

  'Bills': {
    defaultColor: Color.blue[500],
    colors: [
      Color.blue[300],
      Color.blue[400],
      Color.blue[500],
      Color.sky[400],
      Color.sky[500],
      Color.cyan[400],
      Color.cyan[500],
    ],
    cards: [
      blueCard(
        Color.blue[500],
        Color.blue[300],
        Color.blue[100]
      ),
      blueCard(
        Color.sky[500],
        Color.sky[300],
        Color.sky[100]
      ),
      blueCard(
        Color.cyan[500],
        Color.cyan[300],
        Color.cyan[100]
      ),
      blueCard(
        Color.blue[400],
        Color.blue[300],
        Color.blue[50]
      ),
    ],
  },

  Subscriptions: {
    defaultColor: Color.purple[500],
    colors: [
      Color.purple[300],
      Color.purple[400],
      Color.purple[500],
      Color.violet[400],
      Color.violet[500],
      Color.fuchsia[400],
      Color.fuchsia[500],
    ],
    cards: [
      purpleCard(
        Color.purple[500],
        Color.purple[300],
        Color.purple[100]
      ),
      purpleCard(
        Color.violet[500],
        Color.violet[300],
        Color.violet[100]
      ),
      purpleCard(
        Color.fuchsia[500],
        Color.fuchsia[300],
        Color.fuchsia[100]
      ),
    ],
  },

  'Savings & Investments': {
    defaultColor: Color.emerald[600],
    colors: [
      Color.emerald[300],
      Color.emerald[200],
      Color.emerald[600],
      Color.teal[400],
      Color.teal[500],
      Color.green[400],
      Color.green[500],
    ],
    cards: [
      greenCard(
        Color.emerald[600],
        Color.emerald[300],
        Color.emerald[100]
      ),
      greenCard(
        Color.teal[500],
        Color.teal[300],
        Color.teal[100]
      ),
      greenCard(
        Color.green[400],
        Color.green[300],
        Color.green[100]
      ),
    ],
  },

  Debt: {
    defaultColor: Color.rose[300],
    colors: [
      Color.rose[200],
      Color.rose[300],
      Color.rose[400],
      Color.stone[300],
      Color.stone[400],
      Color.red[300],
      Color.red[400],
    ],
    cards: [
      roseCard(
        Color.rose[300],
        Color.rose[300],
        Color.rose[100]
      ),
      roseCard(
        Color.stone[400],
        Color.stone[300],
        Color.stone[100]
      ),
      roseCard(
        Color.rose[200],
        Color.rose[300],
        Color.rose[50]
      ),
    ],
  },
};

const FALLBACK_THEME: BudgetCategoryTheme = {
  defaultColor: Color.blue[500],
  colors: [
    Color.blue[300],
    Color.blue[400],
    Color.blue[500],
    Color.teal[400],
    Color.teal[500],
    Color.purple[400],
    Color.purple[500],
  ],
  cards: [
    blueCard(
      Color.blue[500],
      Color.blue[300],
      Color.blue[100]
    ),
  ],
};

export function getBudgetCategoryTheme(
  sectionTitle: string
): BudgetCategoryTheme {
  return (
    BUDGET_CATEGORY_THEMES[sectionTitle] ??
    FALLBACK_THEME
  );
}

export function getBudgetCardTheme(
  sectionTitle: string,
  itemColor: string,
  itemIndex: number
): BudgetCardTheme {
  const theme = getBudgetCategoryTheme(sectionTitle);

  const matchingCard = theme.cards.find(
    (card) => card.color === itemColor
  );

  if (matchingCard) {
    return matchingCard;
  }

  const fallbackCard =
    theme.cards[itemIndex % theme.cards.length];

  return (
    fallbackCard ?? {
      color: itemColor,
      gradient: [itemColor, Color.grayscale[950]],
      outline: 'rgba(0, 0, 0, 0.5)',
    }
  );
}

export function getDefaultBudgetColor(
  sectionTitle: string
): string {
  return getBudgetCategoryTheme(sectionTitle).defaultColor;
}