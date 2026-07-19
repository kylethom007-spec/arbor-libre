import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { db } from '../data/db';
import { createSite, deleteSite, renameSite } from '../data/journal';
import { createBookPdf, downloadPdf, loadBookPdfData } from '../lib/bookPdf';
import type { Site } from '../types';

/**
 * Book management gets a first-class screen because choosing where a tree
 * belongs is core navigation, not an obscure device setting.
 *
 * Internally these records remain `Site` objects. Renaming the database type
 * would add migration risk without changing what the user sees or how it works.
 */
export function BooksPage() {
  const navigate = useNavigate();
  const { currentSite, sites, refreshSites, chooseSite } = useApp();
  const trees = useLiveQuery(() => db.trees.toArray(), [], []);
  const [newBookName, setNewBookName] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [editingName, setEditingName] = useState('');
  const [deletingId, setDeletingId] = useState<string>();
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const bookStats = useMemo(() => {
    const stats = new Map<string, { count: number; updatedAt: string }>();
    for (const site of sites) stats.set(site.id, { count: 0, updatedAt: site.updatedAt });
    for (const tree of trees) {
      const current = stats.get(tree.siteId);
      if (!current) continue;
      current.count += 1;
      if (tree.updatedAt > current.updatedAt) current.updatedAt = tree.updatedAt;
    }
    return stats;
  }, [sites, trees]);

  async function openBook(site: Site): Promise<void> {
    setBusy(`Opening ${site.name}…`); setError('');
    try { await chooseSite(site.id); navigate('/'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Book could not be opened.'); }
    finally { setBusy(''); }
  }

  async function addBook(): Promise<void> {
    if (!newBookName.trim()) return;
    setBusy('Creating book…'); setError(''); setMessage('');
    try {
      const book = await createSite(newBookName);
      await refreshSites();
      await chooseSite(book.id);
      setNewBookName('');
      setMessage(`${book.name} was created and selected.`);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Book could not be created.'); }
    finally { setBusy(''); }
  }

  function beginRename(site: Site): void {
    setDeletingId(undefined);
    setEditingId(site.id);
    setEditingName(site.name);
    setError(''); setMessage('');
  }

  async function saveRename(site: Site): Promise<void> {
    setBusy(`Renaming ${site.name}…`); setError('');
    try {
      const renamed = await renameSite(site.id, editingName);
      await refreshSites();
      setEditingId(undefined);
      setMessage(`Book renamed to ${renamed.name}.`);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Book could not be renamed.'); }
    finally { setBusy(''); }
  }

  async function removeBook(site: Site): Promise<void> {
    setBusy(`Deleting ${site.name}…`); setError(''); setMessage('');
    try {
      const replacement = await deleteSite(site.id);
      await refreshSites();
      await chooseSite(replacement.id);
      setDeletingId(undefined);
      setMessage(`${site.name} and all of its entries were deleted.`);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Book could not be deleted.'); }
    finally { setBusy(''); }
  }

  async function exportBookPdf(site: Site): Promise<void> {
    setBusy(`Building ${site.name} PDF…`); setError(''); setMessage('');
    try {
      const data = await loadBookPdfData(site.id);
      const result = await createBookPdf(data);
      downloadPdf(result);
      setMessage(`${site.name} downloaded as a ${result.pageCount}-page PDF.`);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'PDF could not be created.'); }
    finally { setBusy(''); }
  }

  return (
    <section>
      <p className="eyebrow">Your collections</p>
      <h1>Books</h1>
      <p className="page-intro">Keep separate tree records for each property, campus, trip, or project.</p>

      {message && <p className="notice notice--success" role="status">{message}</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {busy && <p className="notice" role="status">{busy}</p>}

      <div className="action-card new-book-card">
        <label><span className="field-label">New book name</span><input value={newBookName} onChange={(event) => setNewBookName(event.target.value)} placeholder="Kiowa, Baylor, Work…" /></label>
        <button className="button button--primary button--wide" type="button" disabled={Boolean(busy) || !newBookName.trim()} onClick={() => void addBook()}>＋ Create book</button>
      </div>

      <div className="book-list">
        {sites.map((site) => {
          const stats = bookStats.get(site.id);
          const isCurrent = currentSite?.id === site.id;
          return (
            <article className={`book-card${isCurrent ? ' book-card--current' : ''}`} key={site.id}>
              <button className="book-card__open" type="button" disabled={Boolean(busy)} onClick={() => void openBook(site)}>
                <span className="book-card__icon" aria-hidden="true">▥</span>
                <span className="book-card__body">
                  <span className="eyebrow">{isCurrent ? 'Open now' : 'Tree book'}</span>
                  <strong>{site.name}</strong>
                  <small>{stats?.count ?? 0} {(stats?.count ?? 0) === 1 ? 'tree entry' : 'tree entries'} · Updated {new Date(stats?.updatedAt ?? site.updatedAt).toLocaleDateString()}</small>
                </span>
                <span className="book-card__arrow" aria-hidden="true">›</span>
              </button>

              {editingId === site.id ? (
                <div className="book-card__panel">
                  <label><span className="field-label">Book name</span><input value={editingName} onChange={(event) => setEditingName(event.target.value)} /></label>
                  <div className="button-row">
                    <button className="button button--secondary" type="button" onClick={() => setEditingId(undefined)}>Cancel</button>
                    <button className="button button--primary" type="button" disabled={Boolean(busy) || !editingName.trim()} onClick={() => void saveRename(site)}>Save name</button>
                  </div>
                </div>
              ) : deletingId === site.id ? (
                <div className="delete-confirmation book-card__panel" role="alert">
                  <strong>Permanently delete “{site.name}”?</strong>
                  <p>Every tree, observation, photograph, and unfinished entry in this book will be removed from this device.</p>
                  <div className="button-row">
                    <button className="button button--secondary" type="button" onClick={() => setDeletingId(undefined)}>Keep book</button>
                    <button className="button button--danger" type="button" disabled={Boolean(busy)} onClick={() => void removeBook(site)}>Yes, delete everything</button>
                  </div>
                </div>
              ) : (
                <div className="book-card__tools">
                  <button className="button button--primary button--wide" type="button" disabled={Boolean(busy)} onClick={() => void exportBookPdf(site)}>↓ Download PDF book</button>
                  <div className="book-card__actions">
                    <button className="button button--secondary" type="button" onClick={() => beginRename(site)}>Rename</button>
                    <button className="button button--danger-outline" type="button" disabled={sites.length < 2} onClick={() => { setEditingId(undefined); setDeletingId(site.id); }}>Delete</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {sites.length === 1 && <p className="privacy-line">Create another book before deleting the final one.</p>}
    </section>
  );
}
