import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db } from '../data/db';
import { TreeCard } from '../components/TreeCard';
import { useApp } from '../context/AppContext';

export function HomePage() {
  const { currentSite } = useApp();
  const [query, setQuery] = useState('');
  const trees = useLiveQuery(
    () => currentSite ? db.trees.where('siteId').equals(currentSite.id).toArray() : [],
    [currentSite?.id],
    [],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return [...trees]
      .filter((tree) => !needle || [
        tree.displayNumber, tree.label, tree.commonName, tree.scientificName, tree.condition,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(needle)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [trees, query]);

  if (!trees.length) {
    return (
      <section className="empty-state">
        <div className="empty-state__tree" aria-hidden="true">♧</div>
        <p className="eyebrow">{currentSite?.name ?? 'Current book'}</p>
        <h1>Add this book’s first tree</h1>
        <p>Photograph a tree, mark its location and condition, then return over time to add observations.</p>
        <Link className="button button--primary button--wide" to="/new">＋ Add your first tree</Link>
        <p className="privacy-line">No account · No tracking · Works offline after first visit</p>
      </section>
    );
  }

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">Tree entries</p><h1>{trees.length} {trees.length === 1 ? 'tree entry' : 'tree entries'}</h1></div>
        <Link className="button button--primary" to="/new">＋ Add</Link>
      </div>
      <label className="search-field">
        <span className="visually-hidden">Search trees</span>
        <span aria-hidden="true">⌕</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, number, condition…" />
      </label>
      <div className="tree-list">
        {filtered.map((tree) => <TreeCard key={tree.id} tree={tree} />)}
      </div>
      {!filtered.length && <p className="center-message">No trees match “{query}”.</p>}
    </section>
  );
}
