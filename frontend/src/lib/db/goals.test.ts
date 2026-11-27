import { formatGoalCountdown, isValidGoalDate, isValidGoalDeadline } from './goals';

describe('goal deadlines', () => {
  it('accepts valid calendar dates only', () => {
    expect(isValidGoalDate('2028-02-29')).toBe(true);
    expect(isValidGoalDate('2027-02-29')).toBe(false);
    expect(isValidGoalDate('2027-13-01')).toBe(false);
  });

  it('rejects deadlines before today', () => {
    const today = new Date(2026, 10, 24, 15);
    expect(isValidGoalDeadline('2026-11-24', today)).toBe(true);
    expect(isValidGoalDeadline('2026-11-25', today)).toBe(true);
    expect(isValidGoalDeadline('2026-11-23', today)).toBe(false);
  });

  it('formats countdowns by calendar day', () => {
    const today = new Date(2026, 10, 24, 15);
    expect(formatGoalCountdown('2026-11-24', today)).toBe('Due today');
    expect(formatGoalCountdown('2026-11-25', today)).toBe('Due in 1 day');
    expect(formatGoalCountdown('2026-11-22', today)).toBe('2 days overdue');
  });
});
