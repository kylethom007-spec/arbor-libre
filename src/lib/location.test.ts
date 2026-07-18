import { describe, expect, it } from 'vitest';
import { distanceMeters, formatDistance } from './location';

describe('distance helpers', () => {
  it('returns zero for the same GPS point', () => {
    expect(distanceMeters(32.8412, -96.7845, 32.8412, -96.7845)).toBe(0);
  });

  it('returns a plausible Dallas block distance', () => {
    const distance = distanceMeters(32.8412, -96.7845, 32.8421, -96.7845);
    expect(distance).toBeGreaterThan(95);
    expect(distance).toBeLessThan(105);
    expect(formatDistance(distance)).toBe('100 m');
  });
});
