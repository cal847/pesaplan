import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import type {
  AppNotification,
  BillReminderResponse,
} from '@/stores/notification-store';

type Props = {
  visible: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onBillReminderResponse: (
    notification: AppNotification,
    response: BillReminderResponse
  ) => void;
};

export function NotificationsModal({
  visible,
  notifications,
  onClose,
  onBillReminderResponse,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.dialog} onPress={(event) => event.stopPropagation()}>
          <View style={styles.header}>
            <Text variant="heading" style={styles.title}>Notifications</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close notifications"
              hitSlop={10}
              onPress={onClose}>
              <Ionicons name="close" size={22} color="#514B61" />
            </Pressable>
          </View>

          {notifications.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="notifications-off-outline" size={28} color="#8A8498" />
              <Text style={styles.emptyText}>No notifications yet.</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}>
              {notifications.map((notification) => (
                <View key={notification.id} style={styles.notification}>
                  <View style={styles.notificationIcon}>
                    <Ionicons name="alert-circle-outline" size={20} color="#5B45B4" />
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.notificationTitle}>{notification.title}</Text>
                    <Text style={styles.message}>{notification.message}</Text>
                    {notification.billReminder && !notification.billReminder.response && (
                      <View style={styles.reminderActions}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => onBillReminderResponse(notification, 'paid')}
                          style={[styles.reminderButton, styles.paidButton]}>
                          <Text style={styles.paidButtonText}>Yes</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => onBillReminderResponse(notification, 'not_paid')}
                          style={styles.reminderButton}>
                          <Text style={styles.reminderButtonText}>No</Text>
                        </Pressable>
                      </View>
                    )}
                    {notification.billReminder?.response === 'paid' && (
                      <Text style={styles.reminderStatus}>
                        Marked paid. Future reminders cancelled.
                      </Text>
                    )}
                    {notification.billReminder?.response === 'not_paid' && (
                      <Text style={styles.reminderStatus}>
                        Future reminders are still active.
                      </Text>
                    )}
                    <Text style={styles.timestamp}>
                      {new Date(notification.createdAt).toLocaleString('en-KE', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 2, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '80%',
    borderRadius: 22,
    padding: 20,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { color: '#231D35', fontSize: 18 },
  list: { flexGrow: 0 },
  listContent: { gap: 12, paddingBottom: 2 },
  notification: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F6F4FC',
  },
  notificationIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EAE5FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1 },
  notificationTitle: { color: '#231D35', fontSize: 14, fontWeight: '700' },
  message: { color: '#514B61', fontSize: 13, lineHeight: 19, marginTop: 3 },
  reminderActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  reminderButton: {
    minWidth: 64,
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#EAE5FA',
  },
  paidButton: { backgroundColor: '#5B45B4' },
  reminderButtonText: { color: '#34229B', fontSize: 12, fontWeight: '700' },
  paidButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  reminderStatus: { color: '#514B61', fontSize: 11, marginTop: 8 },
  timestamp: { color: '#8A8498', fontSize: 11, marginTop: 7 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28, gap: 10 },
  emptyText: { color: '#777382', fontSize: 14 },
});
