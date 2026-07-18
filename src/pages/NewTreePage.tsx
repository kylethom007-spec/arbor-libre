import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConditionPicker } from '../components/ConditionPicker';
import { discardDraft, finalizeDraft, getLatestDraft, saveDraft } from '../data/journal';
import { useApp } from '../context/AppContext';
import { createId } from '../lib/ids';
import { processPhoto } from '../lib/images';
import { captureCurrentLocation } from '../lib/location';
import { useObjectUrl } from '../hooks/useObjectUrl';
import type { DraftPhoto, TreeDraft } from '../types';

function blankDraft(siteId: string): TreeDraft {
  const now = new Date().toISOString();
  return {
    id: createId(), siteId, identificationStatus: 'unknown', condition: 'good',
    photos: [], createdAt: now, updatedAt: now,
  };
}

function DraftPhotoView({ photo, onRemove }: { photo: DraftPhoto; onRemove: () => void }) {
  const url = useObjectUrl(photo.thumbnailBlob);
  return (
    <div className="draft-photo">
      {url && <img src={url} alt="Tree selected for this entry" />}
      <button type="button" onClick={onRemove} aria-label="Remove photograph">×</button>
    </div>
  );
}

function hasMeaningfulWork(draft: TreeDraft): boolean {
  return Boolean(
    draft.photos.length || draft.latitude !== undefined || draft.notes?.trim() ||
    draft.label?.trim() || draft.commonName?.trim() || draft.scientificName?.trim() ||
    draft.dbhInches !== undefined || draft.locationNote?.trim(),
  );
}

export function NewTreePage() {
  const { currentSite } = useApp();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<TreeDraft | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentSite) return;
    let cancelled = false;
    void getLatestDraft(currentSite.id).then((saved) => {
      if (!cancelled) {
        setDraft(saved ?? blankDraft(currentSite.id));
        if (saved) setMessage('Resumed your unfinished entry.');
      }
    });
    return () => { cancelled = true; };
  }, [currentSite?.id]);

  // DRAFT SAFETY: after any meaningful field action, debounce a local save. A
  // camera interruption, incoming call, or accidental tab close should not erase work.
  useEffect(() => {
    if (!draft || !hasMeaningfulWork(draft)) return;
    const timer = window.setTimeout(() => { void saveDraft(draft); }, 450);
    return () => window.clearTimeout(timer);
  }, [draft]);

  function patchDraft(changes: Partial<TreeDraft>): void {
    setDraft((current) => current ? { ...current, ...changes, updatedAt: new Date().toISOString() } : current);
  }

  async function handlePhotos(files: FileList | null): Promise<void> {
    if (!files || !draft) return;
    setBusy('Processing photos…'); setError('');
    try {
      const room = Math.max(0, 6 - draft.photos.length);
      const chosen = Array.from(files).slice(0, room);
      const processed = await Promise.all(chosen.map((file, index) =>
        processPhoto(file, draft.photos.length === 0 && index === 0 ? 'whole' : 'other')));
      patchDraft({ photos: [...draft.photos, ...processed] });
      setMessage(`${processed.length} photo${processed.length === 1 ? '' : 's'} ready.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The photo could not be processed.');
    } finally {
      setBusy('');
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function handleLocation(): Promise<void> {
    setBusy('Finding location…'); setError('');
    try {
      const reading = await captureCurrentLocation();
      patchDraft({
        latitude: reading.latitude, longitude: reading.longitude,
        locationAccuracyMeters: reading.accuracyMeters,
        locationCapturedAt: reading.capturedAt,
      });
      setMessage(`Location saved (about ${Math.round(reading.accuracyMeters)} m accuracy).`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Location could not be captured.');
    } finally { setBusy(''); }
  }

  async function handleSave(): Promise<void> {
    if (!draft) return;
    setBusy('Saving tree…'); setError('');
    try {
      const tree = await finalizeDraft(draft);
      navigate(`/tree/${tree.id}`, { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The tree could not be saved.');
      setBusy('');
    }
  }

  async function handleDiscard(): Promise<void> {
    if (!draft || !window.confirm('Discard this unfinished entry?')) return;
    await discardDraft(draft.id);
    navigate('/');
  }

  if (!draft) return <p className="center-message">Preparing a new entry…</p>;

  return (
    <section className="capture-page">
      <div className="page-heading"><div><p className="eyebrow">Quick capture</p><h1>New tree</h1></div><button className="text-button" onClick={handleDiscard}>Discard</button></div>

      {message && <p className="notice notice--success" role="status">{message}</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}

      <div className="field-card">
        <h2><span className="step-number">1</span> Photograph</h2>
        <p className="field-hint">Start with the whole tree. Add leaf, bark, or problem photos if useful.</p>
        <input
          ref={fileInput} className="visually-hidden" id="tree-photo" type="file"
          accept="image/*" capture="environment" multiple
          onChange={(event) => void handlePhotos(event.target.files)}
        />
        <button className="button button--camera button--wide" type="button" onClick={() => fileInput.current?.click()} disabled={Boolean(busy) || draft.photos.length >= 6}>
          <span aria-hidden="true">▣</span> Take or choose photo
        </button>
        {draft.photos.length > 0 && <div className="draft-photos">{draft.photos.map((photo) => (
          <DraftPhotoView key={photo.id} photo={photo} onRemove={() => patchDraft({ photos: draft.photos.filter((item) => item.id !== photo.id) })} />
        ))}</div>}
        <p className="privacy-line">Photos stay in this browser. Hidden EXIF data is removed.</p>
      </div>

      <div className="field-card">
        <h2><span className="step-number">2</span> Location</h2>
        <button className="button button--secondary button--wide" type="button" onClick={() => void handleLocation()} disabled={Boolean(busy)}>
          <span aria-hidden="true">⌖</span> {draft.latitude === undefined ? 'Capture location' : 'Update location'}
        </button>
        {draft.latitude !== undefined && (
          <p className="captured-value">✓ Saved · ±{Math.round(draft.locationAccuracyMeters ?? 0)} m</p>
        )}
        <p className="privacy-line">One reading when you tap. No background tracking.</p>
      </div>

      <div className="field-card">
        <h2><span className="step-number">3</span> Condition</h2>
        <ConditionPicker value={draft.condition} onChange={(condition) => patchDraft({ condition })} />
      </div>

      <label className="field-card field-card--label">
        <span className="field-label">Quick note <small>optional</small></span>
        <textarea value={draft.notes ?? ''} onChange={(event) => patchDraft({ notes: event.target.value })} placeholder="Dead branch on north side, recently planted…" rows={3} />
      </label>

      <details className="details-card">
        <summary>Add details <span>optional</span></summary>
        <div className="details-card__body">
          <label><span className="field-label">Tree label</span><input value={draft.label ?? ''} onChange={(event) => patchDraft({ label: event.target.value })} placeholder="Oak by west gate" /></label>
          <label><span className="field-label">Common name</span><input value={draft.commonName ?? ''} onChange={(event) => patchDraft({ commonName: event.target.value, identificationStatus: event.target.value ? 'suggested' : 'unknown' })} placeholder="Unknown is fine" /></label>
          <label><span className="field-label">Scientific name</span><input value={draft.scientificName ?? ''} onChange={(event) => patchDraft({ scientificName: event.target.value })} placeholder="Optional" /></label>
          <label><span className="field-label">DBH <small>inches, optional</small></span><input type="number" min="0" step="0.1" inputMode="decimal" value={draft.dbhInches ?? ''} onChange={(event) => patchDraft({ dbhInches: event.target.value ? Number(event.target.value) : undefined })} placeholder="Trunk diameter at 4.5 ft" /></label>
          <label><span className="field-label">Location description</span><input value={draft.locationNote ?? ''} onChange={(event) => patchDraft({ locationNote: event.target.value })} placeholder="West lawn near loading dock" /></label>
        </div>
      </details>

      <div className="sticky-save">
        {busy && <span className="busy-label" role="status">{busy}</span>}
        <button className="button button--primary button--wide" type="button" disabled={Boolean(busy)} onClick={() => void handleSave()}>
          Save tree
        </button>
      </div>
    </section>
  );
}
