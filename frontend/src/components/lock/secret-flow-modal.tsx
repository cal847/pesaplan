import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PAGE_BACKGROUND } from '@/constants/colors';
import { describeFailure, explainCheck } from '@/lib/lock/messages';
import {
  checkSecret,
  formatWait,
  RECOVERY_QUESTIONS,
  type RecoveryQuestionId,
  type SecretKind,
} from '@/lib/lock/rules';
import {
  createSecret,
  setRecoveryAnswer as saveRecoveryAnswer,
  verifyRecoveryAnswer,
  verifySecret,
} from '@/lib/lock/service';
import { errorName, logger } from '@/lib/logging/logger';

import { SecretInput } from './secret-input';

export type FlowMode = 'create' | 'change' | 'verify' | 'recovery' | 'recover';
type Step =
  | 'current'
  | 'kind'
  | 'new'
  | 'confirm'
  | 'recovery-question'
  | 'recovery-answer'
  | 'recovery-confirm'
  | 'recover-answer'
  | 'recover-new'
  | 'recover-confirm';

type Props = {
  visible: boolean;
  mode: FlowMode;
  currentKind: SecretKind;
  recoveryQuestionId?: RecoveryQuestionId | null;
  onClose: () => void;
  onDone: (secret?: string) => void; // "verify" passes back the secret that was just checked
};

const KIND_OPTIONS: { kind: SecretKind; icon: keyof typeof Ionicons.glyphMap; name: string}[] = [
  { kind: 'pin', icon: 'keypad-outline', name: '6-digit PIN' },
  { kind: 'password', icon: 'text-outline', name: 'Password' },
];

function SecretFlowContent({
  mode,
  currentKind,
  recoveryQuestionId: initialRecoveryQuestionId,
  onClose,
  onDone,
}: Omit<Props, 'visible'>) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(() =>
    mode === 'create'
      ? 'kind'
      : mode === 'recover'
        ? 'recover-answer'
        : 'current'
  );
  const [kind, setKind] = useState<SecretKind>(
    mode === 'change' || mode === 'recover' ? currentKind : 'pin'
  );
  const [candidate, setCandidate] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [working, setWorking] = useState(false);
  const [questionId, setQuestionId] = useState<RecoveryQuestionId>(
    initialRecoveryQuestionId ?? RECOVERY_QUESTIONS[0].id
  );
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [confirmRecoveryAnswer, setConfirmRecoveryAnswer] = useState('');

  const fail = (text: string) => {
    setMessage(text);
    setShakeKey((k) => k + 1);
  };

  async function handle(secret: string) {
    if (working) return;
    setMessage(null);

    if (step === 'current') {
      setWorking(true);
      const result = await verifySecret(secret);
      setWorking(false);
      if (!result.ok) return fail(describeFailure(result, currentKind));
      if (mode === 'verify') {
        onDone(secret);
        onClose();
      } else if (mode === 'recovery') {
        setStep('recovery-question');
      } else {
        setStep('kind');
      }
      return;
    }

    if (step === 'new' || step === 'recover-new') {
      const check = checkSecret(kind, secret);
      if (check !== 'ok') return fail(explainCheck(kind, check));
      setCandidate(secret);
      setStep(mode === 'recover' ? 'recover-confirm' : 'confirm');
      return;
    }

    // confirm
    if (secret !== candidate) {
      setCandidate('');
      setStep(mode === 'recover' ? 'recover-new' : 'new');
      return fail("Those didn't match. Try again.");
    }

    if (mode === 'create') {
      setStep('recovery-question');
      setMessage(null);
      return;
    }

    setWorking(true);
    const saved = await createSecret(kind, secret);
    setWorking(false);
    if (saved === 'ok') {
      onDone();
      onClose();
    } else {
      fail('Something went wrong. Try again.');
    }
  }

  async function submitRecoveryAnswer() {
    if (working) return;
    if (!recoveryAnswer.trim()) return fail('Enter an answer to continue.');

    setWorking(true);
    try {
      const result = await verifyRecoveryAnswer(recoveryAnswer);
      if (!result.ok) {
        if (result.reason === 'locked') {
          fail(`Too many attempts. Try again in ${formatWait(result.secondsLeft)}.`);
        } else if (result.reason === 'wrong') {
          fail(`Wrong answer. ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left before a lockout.`);
        } else {
          fail('No recovery question is set up for this app lock.');
        }
        return;
      }

      setRecoveryAnswer('');
      setStep('recover-new');
      setMessage(null);
    } catch (error) {
      logger.error('lock.recovery.verification_failed_unexpectedly', {
        errorName: errorName(error),
      });
      fail('Could not verify your answer. Try again.');
    } finally {
      setWorking(false);
    }
  }

  async function saveRecovery() {
    if (working) return;
    const answer = recoveryAnswer.trim();
    if (!answer) return fail('Enter an answer to continue.');
    if (answer !== confirmRecoveryAnswer.trim()) {
      setConfirmRecoveryAnswer('');
      return fail("Those answers didn't match. Try again.");
    }

    setWorking(true);
    try {
      if (mode === 'recovery') {
        const result = await saveRecoveryAnswer(questionId, answer);
        if (result !== 'ok') {
          fail(result === 'missing' ? 'Set up an app lock before adding recovery.' : 'Enter a valid answer.');
          return;
        }
      } else {
        const result = await createSecret(kind, candidate, {
          questionId,
          answer,
        });
        if (result !== 'ok') {
          fail('Could not save your app lock and recovery answer. Try again.');
          return;
        }
      }

      onDone();
      onClose();
    } catch (error) {
      logger.error('lock.recovery.setup_failed', {
        operation: mode,
        errorName: errorName(error),
      });
      fail('Could not save your recovery details. Try again.');
    } finally {
      setWorking(false);
    }
  }

  const noun = (k: SecretKind) => (k === 'pin' ? 'PIN' : 'password');
  const selectedQuestion =
    RECOVERY_QUESTIONS.find((question) => question.id === questionId) ??
    RECOVERY_QUESTIONS[0];

  return (
    <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.close} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color="#1A1A1A" />
        </Pressable>

        <View style={styles.body}>
          {step === 'kind' && (
            <View style={styles.kindWrap}>
              <Text variant="heading" style={styles.title}>How do you want to unlock?</Text>
              {KIND_OPTIONS.map((o) => (
                <Pressable
                  key={o.kind}
                  style={styles.kindCard}
                  onPress={() => {
                    setKind(o.kind);
                    setStep('new');
                  }}>
                  <Ionicons name={o.icon} size={24} color="#3F2FD6" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kindName}>{o.name}</Text>
                    {/* <Text style={styles.kindHint}>{o.hint}</Text> */}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#999" />
                </Pressable>
              ))}
            </View>
          )}

          {step === 'current' && (
            <SecretInput
              key="current"
              kind={currentKind}
              title={mode === 'verify' ? `Enter your ${noun(currentKind)}` : `Enter your current ${noun(currentKind)}`}
              subtitle={mode === 'verify' ? 'This turns the app lock off.' : undefined}
              message={message}
              disabled={working}
              shakeKey={shakeKey}
              autoFocus
              onComplete={handle}
            />
          )}

          {step === 'new' && (
            <SecretInput
              key="new"
              kind={kind}
              title={`Choose a ${noun(kind)}`}
              subtitle={kind === 'pin' ? 'Do not reuse your PINs, I dont have a security budget.' : 'Do not reuse your passwords, I dont have a security budget.'}
              message={message}
              shakeKey={shakeKey}
              autoFocus
              onComplete={handle}
            />
          )}

          {(step === 'confirm' || step === 'recover-confirm') && (
            <SecretInput
              key="confirm"
              kind={kind}
              title={`Confirm your ${noun(kind)}`}
              // subtitle="Enter it once more."
              message={message}
              disabled={working}
              shakeKey={shakeKey}
              autoFocus
              onComplete={handle}
            />
          )}

          {step === 'recover-answer' && (
            <View style={styles.recoveryForm}>
              <Text variant="heading" style={styles.title}>Forgot your {noun(kind)}?</Text>
              <Text style={styles.recoveryHint}>{selectedQuestion.question}</Text>
              <TextInput
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                value={recoveryAnswer}
                onChangeText={setRecoveryAnswer}
                placeholder="Your recovery answer"
                placeholderTextColor="#AAA"
                style={styles.input}
                maxLength={80}
                returnKeyType="done"
                onSubmitEditing={submitRecoveryAnswer}
              />
              <Text style={styles.message}>{message ?? ' '}</Text>
              <Pressable
                style={[styles.button, (working || !recoveryAnswer.trim()) && styles.buttonOff]}
                disabled={working || !recoveryAnswer.trim()}
                onPress={submitRecoveryAnswer}
              >
                <Text style={styles.buttonText}>Verify answer</Text>
              </Pressable>
            </View>
          )}

          {step === 'recover-new' && (
            <SecretInput
              key="recover-new"
              kind={kind}
              title={`Choose a new ${noun(kind)}`}
              message={message}
              disabled={working}
              shakeKey={shakeKey}
              autoFocus
              onComplete={handle}
            />
          )}

          {step === 'recovery-question' && (
            <View style={styles.recoveryWrap}>
              <Text variant="heading" style={styles.title}>Set a recovery question</Text>
              <Text style={styles.recoveryHint}>
                You’ll use this answer to reset your {mode === 'create' ? noun(kind) : 'app lock'}.
              </Text>
              {RECOVERY_QUESTIONS.map((question) => (
                <Pressable
                  key={question.id}
                  style={styles.question}
                  onPress={() => {
                    setQuestionId(question.id);
                    setMessage(null);
                    setStep('recovery-answer');
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.questionText}>{question.question}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#817A99" />
                </Pressable>
              ))}
            </View>
          )}

          {step === 'recovery-answer' && (
            <View style={styles.recoveryForm}>
              <Text variant="heading" style={styles.title}>Your recovery answer</Text>
              <Text style={styles.recoveryHint}>{selectedQuestion.question}</Text>
              <TextInput
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                value={recoveryAnswer}
                onChangeText={setRecoveryAnswer}
                secureTextEntry
                placeholder="Enter your answer"
                placeholderTextColor="#AAA"
                style={styles.input}
                maxLength={80}
                returnKeyType="next"
                onSubmitEditing={() => {
                  if (!recoveryAnswer.trim()) return fail('Enter an answer to continue.');
                  setStep('recovery-confirm');
                  setMessage(null);
                }}
              />
              <Text style={styles.message}>{message ?? ' '}</Text>
              <Pressable
                style={[styles.button, !recoveryAnswer.trim() && styles.buttonOff]}
                disabled={!recoveryAnswer.trim()}
                onPress={() => {
                  setStep('recovery-confirm');
                  setMessage(null);
                }}
              >
                <Text style={styles.buttonText}>Continue</Text>
              </Pressable>
            </View>
          )}

          {step === 'recovery-confirm' && (
            <View style={styles.recoveryForm}>
              <Text variant="heading" style={styles.title}>Confirm your answer</Text>
              <Text style={styles.recoveryHint}>{selectedQuestion.question}</Text>
              <TextInput
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                value={confirmRecoveryAnswer}
                onChangeText={setConfirmRecoveryAnswer}
                secureTextEntry
                placeholder="Enter your answer again"
                placeholderTextColor="#AAA"
                style={styles.input}
                maxLength={80}
                returnKeyType="done"
                onSubmitEditing={saveRecovery}
              />
              <Text style={styles.message}>{message ?? ' '}</Text>
              <Pressable
                style={[styles.button, (working || !confirmRecoveryAnswer.trim()) && styles.buttonOff]}
                disabled={working || !confirmRecoveryAnswer.trim()}
                onPress={saveRecovery}
              >
                <Text style={styles.buttonText}>Save recovery question</Text>
              </Pressable>
            </View>
          )}
        </View>
    </View>
  );
}

export function SecretFlowModal(props: Props) {
  const { visible, ...contentProps } = props;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={props.onClose}
    >
      {visible ? (
        <SecretFlowContent
          key={`${contentProps.mode}:${contentProps.recoveryQuestionId ?? ''}`}
          {...contentProps}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAGE_BACKGROUND },
  close: { alignSelf: 'flex-start', paddingHorizontal: 16 },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: {
    fontSize: 22,
    color: '#1A1A1A',
    textAlign: 'center',
    marginBottom: 20,
  },
  kindWrap: { width: '100%', paddingHorizontal: 24 },
  kindCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 16,
    backgroundColor: '#FFF', marginBottom: 12, borderWidth: 1, borderColor: '#E5E3F0',
  },
  kindName: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  kindHint: { fontSize: 12, color: '#777', marginTop: 2 },
  recoveryWrap: { width: '100%', paddingHorizontal: 24 },
  recoveryForm: { width: '100%', paddingHorizontal: 28, alignItems: 'center' },
  recoveryHint: { color: '#666', fontSize: 14, marginBottom: 18, textAlign: 'center' },
  question: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E3F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  questionText: { color: '#29243A', flex: 1, fontSize: 14 },
  input: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: '#3F2FD6',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#FFF',
    color: '#1A1A1A',
    fontSize: 16,
  },
  message: { color: '#D6393F', minHeight: 34, marginTop: 10, textAlign: 'center' },
  button: {
    width: '100%',
    backgroundColor: '#3F2FD6',
    borderRadius: 20,
    paddingVertical: 13,
    alignItems: 'center',
  },
  buttonOff: { opacity: 0.45 },
  buttonText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
});