import { describe, expect, it } from 'vitest';
import { googleMapsSatelliteUrl, googleMapsSearchUrl, googleMapsWalkingDirectionsUrl } from './maps';

describe('Google Maps handoff links', () => {
  it('constructs universal URLs without an API key', () => {
    expect(googleMapsSearchUrl(32.84, -96.78)).toContain('query=32.84%2C-96.78');
    expect(googleMapsSatelliteUrl(32.84, -96.78)).toContain('basemap=satellite');
    expect(googleMapsWalkingDirectionsUrl(32.84, -96.78)).toContain('travelmode=walking');
  });
});
