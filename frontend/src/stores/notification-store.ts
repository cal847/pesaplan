import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
};

type NotificationStore = {
  notifications: AppNotification[];
  addNotification: (notification: Omit<AppNotification, 'read'>) => void;
  markAllNotificationsRead: () => void;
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
    }),
    {
      name: 'pesabudge-notifications',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
