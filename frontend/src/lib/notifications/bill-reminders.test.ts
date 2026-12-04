import {
  billOverdueMessage,
  billReminderMessage,
  buildBillOverdueOccurrences,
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

  it('schedules overdue notices with increasing day counts after the due date', () => {
    const now = new Date(2026, 2, 11, 8);
    const occurrences = buildBillOverdueOccurrences('2026-03-10', now, 3);

    expect(occurrences.map(({ daysOverdue }) => daysOverdue)).toEqual([1, 2, 3]);
    expect(occurrences.every(({ triggerDate }) => triggerDate.getHours() === 9)).toBe(true);
    expect(billOverdueMessage('Rent', 1)).toBe(
      'Bill Overdue: Rent is overdue by 1 Days. Already Paid (Yes/No)'
    );
  });

  it('continues the overdue count after a missed 9 a.m. notice', () => {
    const now = new Date(2026, 2, 11, 10);
    const occurrences = buildBillOverdueOccurrences('2026-03-10', now, 2);

    expect(occurrences.map(({ daysOverdue }) => daysOverdue)).toEqual([2, 3]);
    expect(occurrences[0].triggerDate).toEqual(new Date(2026, 2, 12, 9));
  });
});
