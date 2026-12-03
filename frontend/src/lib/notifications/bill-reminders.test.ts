import {
  advanceMonthlyDueDate,
  billReminderMessage,
  buildBillReminderOccurrences,
  nextMonthlyDueDate,
} from './bill-reminders';

describe('bill reminders', () => {
  it('schedules the 7-, 3-, 1-day and due-date reminders at local 9 a.m.', () => {
    const now = new Date(2026, 0, 1, 8);
    const occurrences = buildBillReminderOccurrences('2026-01-08', now);

    expect(occurrences.map(({ daysBefore }) => daysBefore)).toEqual([7, 3, 1, 0]);
    expect(occurrences.every(({ triggerDate }) => triggerDate.getHours() === 9)).toBe(true);
  });

  it('does not schedule reminders whose time has already passed', () => {
    const now = new Date(2026, 0, 1, 10);
    const occurrences = buildBillReminderOccurrences('2026-01-08', now);

    expect(occurrences.map(({ daysBefore }) => daysBefore)).toEqual([3, 1, 0]);
  });

  it('rejects invalid due dates and formats subscription and due-today messages', () => {
    expect(buildBillReminderOccurrences('2026-02-30')).toEqual([]);
    expect(billReminderMessage('Internet', 'Subscriptions', 0)).toBe(
      'Reminder: Your subscription payment for Internet is due today. Did you already pay it? (Yes, No)'
    );
    expect(billReminderMessage('Power', 'Household bills', 3)).toBe(
      'Reminder: Your bill payment for Power is due in 3 days. Did you already pay it? (Yes, No)'
    );
  });

  it('rolls recurring dates across year boundaries and clamps short months', () => {
    expect(nextMonthlyDueDate('2026-12-31', 31)).toBe('2027-01-31');
    expect(nextMonthlyDueDate('2027-01-31', 31)).toBe('2027-02-28');
    expect(nextMonthlyDueDate('2028-01-31', 31)).toBe('2028-02-29');
    expect(nextMonthlyDueDate('2028-02-29', 31)).toBe('2028-03-31');
  });

  it('advances a paid cycle and catches up overdue cycles without losing the anchor day', () => {
    expect(advanceMonthlyDueDate('2026-01-31', 31, '2026-01-20', true)).toBe(
      '2026-02-28'
    );
    expect(advanceMonthlyDueDate('2026-01-31', 31, '2026-04-01', false)).toBe(
      '2026-04-30'
    );
    expect(advanceMonthlyDueDate('2026-01-31', 31, '2026-03-01', false)).toBe(
      '2026-03-31'
    );
  });
});
