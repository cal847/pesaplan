import { Ionicons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { ReactNode, useEffect, useState } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';

import { PAGE_BACKGROUND } from '@/constants/colors';
import { useLockStore } from '@/stores/lock-store';

import { UnlockScreen } from './unlock-screen';

function Cover() {
  return (
    <View style={styles.cover}>
      <Ionicons name="wallet" size={44} color="#3F2FD6" />
    </View>
  );
}

export function LockGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const status = useLockStore((s) => s.status);
  const enabled = useLockStore((s) => s.config.enabled);
  const [away, setAway] = useState(false);

  useEffect(() => {
    // is initialised in root layout (_layout.tsx)
    // useLockStore.getState().init();
    const sub = AppState.addEventListener('change', (next) => {
      const { onBackground, onForeground } = useLockStore.getState();

      setAway(next !== 'active');

      if (next === 'background') onBackground();
      if (next === 'active') onForeground();
    });

    return () => sub.remove();
  }, []);

  const locked = status === 'locked';
  const showUnlockModal =
    locked && pathname !== '/' && pathname !== '/unlock';

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        importantForAccessibility={showUnlockModal ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={showUnlockModal}
      >
        {children}
      </View>

      <Modal
        visible={showUnlockModal}
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View style={styles.modalContent}>
          <UnlockScreen />
        </View>
      </Modal>

      {!locked && (status === 'loading' || (enabled && away)) && <Cover />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  modalContent: {
    flex: 1,
    backgroundColor: PAGE_BACKGROUND,
  },
  cover: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: PAGE_BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});