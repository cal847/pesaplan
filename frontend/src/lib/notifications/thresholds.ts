export function getThresholdTransitions(
  percentUsed: number,
  previouslySent: number[],
  thresholds: readonly number[]
) {
  const active = previouslySent.filter((threshold) => percentUsed >= threshold);
  const triggered = thresholds.filter(
    (threshold) => percentUsed >= threshold && !active.includes(threshold)
  );

  return { active, triggered };
}
