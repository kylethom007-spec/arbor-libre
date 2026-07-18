import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createSite, deleteSite } from '../data/journal';
import { createBackup, downloadBlob, restoreBackup } from '../lib/backup';
import { formatBytes, getStorageReport, requestPersistentStorage } from '../lib/storage';
import { useApp } from '../context/AppContext';
import type { StorageReport } from '../types';

export function SettingsPage() {
  const { currentSite, sites, refreshSites, chooseSite } = useApp();
  const restoreInput = useRef<HTMLInputElement>(null);
  const [newSiteName, setNewSiteName] = useState('');
  const [storage, setStorage] = useState<StorageReport>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmingSiteDelete, setConfirmingSiteDelete] = useState(false);

  useEffect(() => { void getStorageReport().then(setStorage); }, []);

  async function addSite(): Promise<void> {
    if (!newSiteName.trim()) return;
    setBusy('Adding site…'); setError('');
    try {
      const site = await createSite(newSiteName);
      await refreshSites();
      await chooseSite(site.id);
      setNewSiteName(''); setMessage('New site created and selected.');
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Site failed.'); }
    finally { setBusy(''); }
  }

  async function removeCurrentSite(): Promise<void> {
    if (!currentSite) return;
    const deletedName = currentSite.name;
    setBusy(`Deleting ${deletedName}…`); setError(''); setMessage('');
    try {
      const replacement = await deleteSite(currentSite.id);
      await refreshSites();
      await chooseSite(replacement.id);
      setConfirmingSiteDelete(false);
      setMessage(`${deletedName} and all of its records were deleted.`);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Inventory could not be deleted.'); }
    finally { setBusy(''); }
  }

  async function exportJournal(): Promise<void> {
    setBusy('Building backup…'); setError('');
    try { const backup = await createBackup(); downloadBlob(backup.blob, backup.filename); setMessage('Backup downloaded. Keep it somewhere safe.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Backup failed.'); }
    finally { setBusy(''); }
  }

  async function importJournal(file?: File): Promise<void> {
    if (!file || !window.confirm('Merge this backup into the journal on this device? Existing records will not be deleted.')) return;
    setBusy('Restoring backup…'); setError('');
    try { const result = await restoreBackup(file); await refreshSites(); setMessage(`Restored ${result.trees} trees and ${result.photos} photos.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Restore failed.'); }
    finally { setBusy(''); if (restoreInput.current) restoreInput.current.value = ''; }
  }

  async function protectStorage(): Promise<void> {
    const granted = await requestPersistentStorage();
    setStorage(await getStorageReport());
    setMessage(granted ? 'The browser granted protected storage.' : 'The browser did not grant protected storage. Regular backups remain important.');
  }

  return (
    <section>
      <Link className="back-link" to="/">‹ Journal</Link><p className="eyebrow">Device and data</p><h1>Settings</h1>
      {message && <p className="notice notice--success" role="status">{message}</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {busy && <p className="notice" role="status">{busy}</p>}

      <div className="action-card">
        <h2>Current site</h2><p>Keep separate inventories for work, a demonstration, or another property.</p>
        <label><span className="field-label">Inventory</span><select value={currentSite?.id ?? ''} onChange={(event) => { setConfirmingSiteDelete(false); void chooseSite(event.target.value); }}>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
        <div className="inline-form"><label><span className="field-label">New site name</span><input value={newSiteName} onChange={(event) => setNewSiteName(event.target.value)} placeholder="SMU sample" /></label><button className="button button--secondary" onClick={() => void addSite()}>Add site</button></div>
        <div className="inventory-delete">
          {!confirmingSiteDelete ? (
            <button className="button button--danger-outline button--wide" type="button" disabled={!currentSite || sites.length < 2 || Boolean(busy)} onClick={() => setConfirmingSiteDelete(true)}>
              Delete current inventory…
            </button>
          ) : (
            <div className="delete-confirmation" role="alert">
              <strong>Permanently delete “{currentSite?.name}”?</strong>
              <p>Every tree, observation, photograph, and unfinished entry in this inventory will be removed from this device.</p>
              <div className="button-row">
                <button className="button button--secondary" type="button" onClick={() => setConfirmingSiteDelete(false)}>Keep inventory</button>
                <button className="button button--danger" type="button" disabled={Boolean(busy)} onClick={() => void removeCurrentSite()}>{busy || 'Yes, delete everything'}</button>
              </div>
            </div>
          )}
          {sites.length < 2 && <small>Create another inventory before deleting this one.</small>}
        </div>
      </div>

      <div className="action-card">
        <h2>Backup and restore</h2><p>Your journal lives in this browser. Download a ZIP regularly, especially before clearing browser data or changing phones.</p>
        <button className="button button--primary button--wide" disabled={Boolean(busy)} onClick={() => void exportJournal()}>↓ Download backup ZIP</button>
        <input ref={restoreInput} className="visually-hidden" type="file" accept=".zip,application/zip" onChange={(event) => void importJournal(event.target.files?.[0])} />
        <button className="button button--secondary button--wide" disabled={Boolean(busy)} onClick={() => restoreInput.current?.click()}>↑ Restore or merge backup</button>
      </div>

      <div className="action-card">
        <h2>Browser storage</h2>
        <p><strong>{formatBytes(storage.usageBytes)}</strong> used of {formatBytes(storage.quotaBytes)} available.</p>
        <p>{storage.isPersistent ? 'Protected storage is active.' : 'Protected storage is not confirmed.'}</p>
        {!storage.isPersistent && <button className="button button--secondary button--wide" onClick={() => void protectStorage()}>Ask browser to protect data</button>}
      </div>

      <div className="privacy-card"><h2>Privacy promise</h2><ul><li>No account or analytics</li><li>No background location tracking</li><li>No automatic photo or journal upload</li><li>Maps and ChatGPT open only when you choose</li></ul></div>
      <p className="version-line">Canopy Ledger · proof-of-concept v0.1.3</p>
    </section>
  );
}
