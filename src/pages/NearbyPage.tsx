import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { TreeCard } from '../components/TreeCard';
import { useApp } from '../context/AppContext';
import { captureCurrentLocation, distanceMeters } from '../lib/location';
import type { LocationReading } from '../types';

export function NearbyPage() {
  const { currentSite } = useApp();
  const [location, setLocation] = useState<LocationReading>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trees = useLiveQuery(
    () => currentSite ? db.trees.where('siteId').equals(currentSite.id).toArray() : [],
    [currentSite?.id], [],
  );
  const nearby = location
    ? trees.filter((tree) => tree.latitude !== undefined && tree.longitude !== undefined)
        .map((tree) => ({ tree, distance: distanceMeters(location.latitude, location.longitude, tree.latitude!, tree.longitude!) }))
        .sort((a, b) => a.distance - b.distance)
    : [];

  async function findNearby(): Promise<void> {
    setBusy(true); setError('');
    try { setLocation(await captureCurrentLocation()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Location failed.'); }
    finally { setBusy(false); }
  }

  return (
    <section>
      <p className="eyebrow">One-time location check</p><h1>Nearby trees</h1>
      <p>Stand near a tree, then compare the closest records. We show candidates instead of opening one automatically.</p>
      <button className="button button--primary button--wide" onClick={() => void findNearby()} disabled={busy}>⌖ {busy ? 'Finding you…' : 'Find nearby trees'}</button>
      <p className="privacy-line">Your position is used for this screen only and is not saved.</p>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {location && !nearby.length && <div className="empty-panel"><strong>No located trees yet.</strong><span>Add GPS to a tree to find it here.</span></div>}
      {nearby.length > 0 && (
        <><h2 className="section-heading">Closest first</h2><div className="tree-list">{nearby.map(({ tree, distance }) => <TreeCard key={tree.id} tree={tree} distanceMeters={distance} />)}</div></>
      )}
    </section>
  );
}
