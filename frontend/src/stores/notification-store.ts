import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
  billReminder?: {
    reminderKey: string;
    itemId: string;
    dueDate: string;
    daysBefore?: 0 | 1 | 3 | 7;
    daysOverdue?: number;
    response?: BillReminderResponse;
  };
};

export type BillReminderResponse = 'paid' | 'not_paid';

type NotificationStore = {
  notifications: AppNotification[];
  addNotification: (notification: Omit<AppNotification, 'read'>) => void;
  markAllNotificationsRead: () => void;
  setBillReminderResponse: (id: string, response: BillReminderResponse) => void;
  markBillReminderPaid: (reminderKey: string) => void;
};

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set) => ({
      notifications: [],
      addNotification: (notification) =>
        set((state) => {
          if (state.notifications.some((item) => item.id === notification.id)) {
            return state;
          }
          return {
            notifications: [
              { ...notification, read: false },
              ...state.notifications,
            ].slice(0, 50),
          };
        }),
      markAllNotificationsRead: () =>
        set((state) => ({
          notifications: state.notifications.map((item) => ({ ...item, read: true })),
        })),
      setBillReminderResponse: (id, response) =>
        set((state) => ({
          notifications: state.notifications.map((item) =>
            item.id === id && item.billReminder
              ? { ...item, billReminder: { ...item.billReminder, response } }
              : item
          ),
        })),
      markBillReminderPaid: (reminderKey) =>
        set((state) => ({
          notifications: state.notifications.map((item) =>
            item.billReminder?.reminderKey === reminderKey
              ? { ...item, billReminder: { ...item.billReminder, response: 'paid' } }
              : item
          ),
        })),
    }),
    {
      name: 'pesabudge-notifications',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
