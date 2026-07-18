/**
 * Google Maps universal URLs require no Maps API key. Coordinates leave the
 * journal only when the user follows one of these links.
 */
export function googleMapsSearchUrl(latitude: number, longitude: number): string {
  const query = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function googleMapsSatelliteUrl(latitude: number, longitude: number): string {
  const center = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps/@?api=1&map_action=map&center=${center}&zoom=20&basemap=satellite`;
}

export function googleMapsWalkingDirectionsUrl(latitude: number, longitude: number): string {
  const destination = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=walking`;
}
