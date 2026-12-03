import { getThresholdTransitions } from './thresholds';

describe('budget alert thresholds', () => {
  it('triggers every newly crossed threshold', () => {
    expect(getThresholdTransitions(85, [], [50, 80, 100])).toEqual({
      active: [],
      triggered: [50, 80],
    });
  });

  it('does not repeat active thresholds and rearms ones usage fell below', () => {
    expect(getThresholdTransitions(75, [50, 80], [50, 80, 100])).toEqual({
      active: [50],
      triggered: [],
    });
    expect(getThresholdTransitions(85, [50], [50, 80, 100])).toEqual({
      active: [50],
      triggered: [80],
    });
  });

  it('uses the separate spending-limit thresholds', () => {
    expect(getThresholdTransitions(100, [], [50, 100])).toEqual({
      active: [],
      triggered: [50, 100],
    });
  });
});
