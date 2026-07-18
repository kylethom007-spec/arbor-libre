import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function AppShell() {
  const { currentSite, loading } = useApp();
  if (loading) return <main className="center-message">Opening your field journal…</main>;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Canopy Ledger</span>
          <strong>{currentSite?.name ?? 'My Trees'}</strong>
        </div>
        <NavLink className="topbar__settings" to="/settings" aria-label="Settings">⚙</NavLink>
      </header>

      <main className="page"><Outlet /></main>

      {/* Labels remain visible: icons alone are harder with glare, gloves, or new users. */}
      <nav className="bottom-nav" aria-label="Main navigation">
        <NavLink to="/" end><span aria-hidden="true">▤</span>Journal</NavLink>
        <NavLink to="/new" className="bottom-nav__add"><span aria-hidden="true">＋</span>Add tree</NavLink>
        <NavLink to="/nearby"><span aria-hidden="true">⌖</span>Nearby</NavLink>
      </nav>
    </div>
  );
}
