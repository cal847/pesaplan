export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type LogValue = string | number | boolean | null;
export type LogField =
  | 'platform'
  | 'operation'
  | 'durationMs'
  | 'thresholdMs'
  | 'step'
  | 'percent'
  | 'milestone'
  | 'permission'
  | 'state'
  | 'result'
  | 'reason'
  | 'errorName'
  | 'errorCode'
  | 'force'
  | 'background'
  | 'totalCount'
  | 'processedCount'
  | 'savedCount'
  | 'duplicateCount'
  | 'unreadableCount'
  | 'schemaVersion'
  | 'fromVersion'
  | 'toVersion'
  | 'migrationVersion'
  | 'budgetItemCount'
  | 'transactionCount'
  | 'goalCount'
  | 'sectionCount'
  | 'attemptsRemaining'
  | 'lockoutSeconds'
  | 'enabled'
  | 'period'
  | 'theme'
  | 'retryCount'
  | 'backupCount'
  | 'count'
  | 'available'
  | 'indeterminate';

export type LogFields = Partial<Record<LogField, LogValue>>;

const SAFE_FIELDS = new Set<string>([
  'platform',
  'operation',
  'durationMs',
  'thresholdMs',
  'step',
  'percent',
  'milestone',
  'permission',
  'state',
  'result',
  'reason',
  'errorName',
  'errorCode',
  'force',
  'background',
  'totalCount',
  'processedCount',
  'savedCount',
  'duplicateCount',
  'unreadableCount',
  'schemaVersion',
  'fromVersion',
  'toVersion',
  'migrationVersion',
  'budgetItemCount',
  'transactionCount',
  'goalCount',
  'sectionCount',
  'attemptsRemaining',
  'lockoutSeconds',
  'enabled',
  'period',
  'theme',
  'retryCount',
  'backupCount',
  'count',
  'available',
  'indeterminate',
]);

function isLogField(key: string): key is LogField {
  return SAFE_FIELDS.has(key);
}

export function sanitizeLogFields(fields: object = {}): LogFields {
  const safe: LogFields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!isLogField(key)) continue;
    if (typeof value === 'string') {
      if (/^[A-Za-z0-9_.:/-]{1,80}$/.test(value)) safe[key] = value;
      continue;
    }
    if (
      typeof value === 'boolean' ||
      value === null ||
      (typeof value === 'number' && Number.isFinite(value))
    ) safe[key] = value;
  }
  return safe;
}

export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

function write(level: LogLevel, event: string, fields?: LogFields): void {
  const timestamp = new Date().toISOString();
  const safeFields = sanitizeLogFields(fields);
  const output = `[${timestamp}] ${level.toUpperCase()} ${event}`;

  if (level === 'debug') console.debug(output, safeFields);
  else if (level === 'info') console.info(output, safeFields);
  else if (level === 'warn') console.warn(output, safeFields);
  else console.error(output, safeFields);
}

export const logger = {
  debug: (event: string, fields?: LogFields) => write('debug', event, fields),
  info: (event: string, fields?: LogFields) => write('info', event, fields),
  warn: (event: string, fields?: LogFields) => write('warn', event, fields),
  error: (event: string, fields?: LogFields) => write('error', event, fields),
  fatal: (event: string, fields?: LogFields) => write('fatal', event, fields),
  slow(event: string, durationMs: number, thresholdMs = 5000): void {
    if (durationMs >= thresholdMs) {
      write('warn', `${event}.slow`, { durationMs, thresholdMs });
    }
  },
};
