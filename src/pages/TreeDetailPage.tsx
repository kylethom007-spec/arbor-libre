import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConditionPicker } from '../components/ConditionPicker';
import { PhotoInputs } from '../components/PhotoInputs';
import { treeTitle } from '../components/TreeCard';
import { db } from '../data/db';
import { addObservation, deleteTree, updateTreeIdentity } from '../data/journal';
import { buildConsultationPrompt, copyText, type ConsultationPurpose } from '../lib/consultation';
import { googleMapsSatelliteUrl, googleMapsSearchUrl, googleMapsWalkingDirectionsUrl } from '../lib/maps';
import { processPhoto } from '../lib/images';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { CONDITION_LABELS, type Condition, type DraftPhoto, type TreePhoto } from '../types';

function StoredPhoto({ photo }: { photo: TreePhoto }) {
  const url = useObjectUrl(photo.blob);
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={`${photo.type} view of tree`} /></a> : null;
}

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

export function TreeDetailPage() {
  const { treeId } = useParams();
  const navigate = useNavigate();
  // `undefined` means the live query is still loading; `null` means it finished
  // and the requested stable tree ID is not present on this device.
  const tree = useLiveQuery(
    async () => treeId ? (await db.trees.get(treeId) ?? null) : null,
    [treeId],
  );
  const observations = useLiveQuery(
    () => treeId ? db.observations.where('treeId').equals(treeId).toArray() : [],
    [treeId], [],
  );
  const photos = useLiveQuery(
    () => treeId ? db.photos.where('treeId').equals(treeId).toArray() : [],
    [treeId], [],
  );
  const [condition, setCondition] = useState<Condition>();
  const [notes, setNotes] = useState('');
  const [dbh, setDbh] = useState('');
  const [newPhotos, setNewPhotos] = useState<DraftPhoto[]>([]);
  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [consultation, setConsultation] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (tree === undefined) {
    return <p className="center-message">Loading tree…</p>;
  }
  if (tree === null) {
    return <section className="empty-state"><h1>Tree not found</h1><Link className="button button--primary" to="/">Back to entries</Link></section>;
  }

  const currentTree = tree;
  const activeCondition = condition ?? tree.condition;
  const orderedObservations = [...observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt));

  async function chooseObservationPhotos(files: FileList | null): Promise<void> {
    if (!files) return;
    setBusy('Processing photos…'); setError('');
    try {
      const selected = Array.from(files).slice(0, Math.max(0, 6 - newPhotos.length));
      setNewPhotos([...newPhotos, ...await Promise.all(selected.map((file) => processPhoto(file, 'other')))]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Photo failed.'); }
    finally { setBusy(''); }
  }

  async function saveObservation(): Promise<void> {
    if (!notes.trim() && !newPhotos.length && condition === undefined && !dbh) {
      setError('Add a note, photo, condition change, or DBH measurement first.'); return;
    }
    setBusy('Saving observation…'); setError('');
    try {
      await addObservation(currentTree, {
        type: 'routine', condition: activeCondition, notes,
        dbhInches: dbh ? Number(dbh) : undefined, photos: newPhotos,
      });
      setNotes(''); setDbh(''); setNewPhotos([]); setCondition(undefined);
      setMessage('Observation added to this tree’s history.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Observation failed.'); }
    finally { setBusy(''); }
  }

  async function saveIdentity(): Promise<void> {
    setBusy('Saving identification…'); setError('');
    try {
      const nextCommonName = commonName.trim() || currentTree.commonName || '';
      const nextScientificName = scientificName.trim() || currentTree.scientificName || '';
      await updateTreeIdentity(currentTree, nextCommonName, nextScientificName, nextCommonName || nextScientificName ? 'confirmed' : 'unknown');
      setMessage('Identification updated and recorded in the history.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Identification failed.'); }
    finally { setBusy(''); }
  }

  async function askChatGPT(purpose: ConsultationPurpose): Promise<void> {
    setError('');
    try {
      await copyText(buildConsultationPrompt(currentTree, purpose));
      setMessage('Prompt copied. In ChatGPT, paste it and upload the useful tree photos yourself.');
      // PRIVACY: This is a plain link, not an API integration. No journal data or
      // photo is transmitted by Arbor Libre; the user chooses what to paste/upload.
      window.open('https://chatgpt.com/', '_blank', 'noopener,noreferrer');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Prompt copy failed.'); }
  }

  async function saveConsultation(): Promise<void> {
    if (!consultation.trim()) { setError('Paste or summarize the consultation first.'); return; }
    setBusy('Saving consultation…'); setError('');
    try {
      await addObservation(currentTree, { type: 'consultation', source: 'chatgpt', notes: consultation });
      setConsultation(''); setMessage('Consultation saved as a dated observation.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Consultation failed.'); }
    finally { setBusy(''); }
  }

  async function handleDelete(): Promise<void> {
    setBusy('Deleting tree…'); setError('');
    try {
      await deleteTree(currentTree.id);
      navigate('/', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The tree could not be deleted.');
      setBusy('');
    }
  }

  return (
    <section>
      <Link className="back-link" to="/">‹ Entries</Link>
      <div className="tree-hero">
        {photos[0] ? <StoredPhoto photo={photos[0]} /> : <div className="tree-hero__placeholder">♧</div>}
        <div className="tree-hero__overlay">
          <span>Tree {tree.displayNumber}</span><h1>{treeTitle(tree)}</h1>
          <strong className={`condition-pill condition-pill--${tree.condition}`}>{CONDITION_LABELS[tree.condition]}</strong>
        </div>
      </div>

      {message && <p className="notice notice--success" role="status">{message}</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}

      <div className="facts-grid">
        <div><span>Identity</span><strong>{tree.commonName || tree.scientificName || 'Unknown'}</strong><small>{tree.identificationStatus}</small></div>
        <div><span>Last updated</span><strong>{new Date(tree.updatedAt).toLocaleDateString()}</strong><small>{orderedObservations.length} {orderedObservations.length === 1 ? 'observation' : 'observations'}</small></div>
        {tree.dbhInches !== undefined && <div><span>DBH</span><strong>{tree.dbhInches} in</strong><small>diameter at 4.5 ft</small></div>}
        <div><span>Location</span><strong>{tree.latitude === undefined ? 'Not saved' : `±${Math.round(tree.locationAccuracyMeters ?? 0)} m`}</strong><small>{tree.locationNote || 'GPS point'}</small></div>
      </div>

      {tree.latitude !== undefined && tree.longitude !== undefined && (
        <div className="action-card">
          <h2>Open location</h2>
          <div className="button-row">
            <a className="button button--secondary" href={googleMapsSearchUrl(tree.latitude, tree.longitude)} target="_blank" rel="noreferrer">Google Maps</a>
            <a className="button button--secondary" href={googleMapsSatelliteUrl(tree.latitude, tree.longitude)} target="_blank" rel="noreferrer">Satellite</a>
            <a className="button button--secondary" href={googleMapsWalkingDirectionsUrl(tree.latitude, tree.longitude)} target="_blank" rel="noreferrer">Walk there</a>
          </div>
          <p className="privacy-line">Coordinates go to Google only after you tap a link.</p>
        </div>
      )}

      <div className="action-card" id="observe">
        <p className="eyebrow">Living record</p><h2>Add an observation</h2>
        <label><span className="field-label">Condition today</span><ConditionPicker value={activeCondition} onChange={setCondition} /></label>
        <label><span className="field-label">What did you notice?</span><textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="New growth, storm damage, insects, watering…" /></label>
        <div className="two-fields">
          <label><span className="field-label">DBH <small>inches, optional</small></span><input type="number" inputMode="decimal" min="0" step="0.1" value={dbh} onChange={(event) => setDbh(event.target.value)} /></label>
          <div><span className="field-label">Photos <small>optional</small></span><PhotoInputs idPrefix="observation" disabled={Boolean(busy) || newPhotos.length >= 6} photoCount={newPhotos.length} onFiles={chooseObservationPhotos} /></div>
        </div>
        <button className="button button--primary button--wide" disabled={Boolean(busy)} onClick={() => void saveObservation()}>{busy || 'Save observation'}</button>
      </div>

      <details className="details-card">
        <summary>Identify or correct tree <span>{tree.identificationStatus}</span></summary>
        <div className="details-card__body">
          <label><span className="field-label">Common name</span><input value={commonName} onChange={(event) => setCommonName(event.target.value)} placeholder={tree.commonName || 'Example: Bur oak'} /></label>
          <label><span className="field-label">Scientific name</span><input value={scientificName} onChange={(event) => setScientificName(event.target.value)} placeholder={tree.scientificName || 'Optional'} /></label>
          <button className="button button--secondary button--wide" onClick={() => void saveIdentity()}>Save identification</button>
        </div>
      </details>

      <details className="details-card">
        <summary>Ask ChatGPT <span>you control sharing</span></summary>
        <div className="details-card__body">
          <p>We copy context without GPS. You choose the chat and upload only the photos you want to share.</p>
          <div className="button-row">
            <button className="button button--secondary" onClick={() => void askChatGPT('identify')}>Help identify</button>
            <button className="button button--secondary" onClick={() => void askChatGPT('disease')}>Check a problem</button>
            <button className="button button--secondary" onClick={() => void askChatGPT('treatment')}>Discuss treatment</button>
          </div>
          <label><span className="field-label">Save the useful answer <small>optional</small></span><textarea value={consultation} onChange={(event) => setConsultation(event.target.value)} rows={5} placeholder="Paste or summarize the answer here so it becomes part of the tree history." /></label>
          <button className="button button--secondary button--wide" onClick={() => void saveConsultation()}>Record consultation</button>
        </div>
      </details>

      {photos.length > 0 && <section><h2 className="section-heading">Photographs</h2><div className="photo-gallery">{photos.map((photo) => <StoredPhoto key={photo.id} photo={photo} />)}</div></section>}

      <section><h2 className="section-heading">History</h2><div className="timeline">
        {orderedObservations.map((observation) => (
          <article className="timeline__item" key={observation.id}>
            <span className={`timeline__dot timeline__dot--${observation.condition ?? 'neutral'}`} />
            <div><strong>{observation.type === 'initial' ? 'Tree added' : observation.type.charAt(0).toUpperCase() + observation.type.slice(1)}</strong><time>{formatWhen(observation.observedAt)}</time>
              {observation.condition && <p>Condition: {CONDITION_LABELS[observation.condition]}</p>}
              {observation.dbhInches !== undefined && <p>DBH: {observation.dbhInches} inches</p>}
              {observation.notes && <p className="preserve-lines">{observation.notes}</p>}
              {observation.source !== 'user' && <small>Source: {observation.source}</small>}
            </div>
          </article>
        ))}
      </div></section>

      <section className="danger-zone">
        <h2>Delete this record</h2>
        <p>Removes this tree, its history, and its photographs from this device.</p>
        {!confirmingDelete ? (
          <button className="button button--danger-outline button--wide" type="button" onClick={() => setConfirmingDelete(true)}>
            Delete tree…
          </button>
        ) : (
          <div className="delete-confirmation" role="alert">
            <strong>Permanently delete Tree {tree.displayNumber}?</strong>
            <p>This cannot be undone unless you have a backup.</p>
            <div className="button-row">
              <button className="button button--secondary" type="button" onClick={() => setConfirmingDelete(false)}>Keep tree</button>
              <button className="button button--danger" type="button" disabled={Boolean(busy)} onClick={() => void handleDelete()}>
                {busy || `Yes, delete Tree ${tree.displayNumber}`}
              </button>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
