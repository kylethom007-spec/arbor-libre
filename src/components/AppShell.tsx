import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function AppShell() {
  const { currentSite, loading } = useApp();
  const location = useLocation();
  const entriesActive = location.pathname === '/' || location.pathname.startsWith('/tree/');
  if (loading) return <main className="center-message">Opening Arbor Libre…</main>;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Arbor Libre</span>
          <strong>{currentSite?.name ?? 'My Trees'}</strong>
        </div>
        <NavLink className="topbar__settings" to="/settings" aria-label="Settings">⚙</NavLink>
      </header>

      <main className="page"><Outlet /></main>

      {/* Labels remain visible: icons alone are harder with glare, gloves, or new users. */}
      <nav className="bottom-nav" aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => entriesActive || isActive ? 'active' : undefined}><span aria-hidden="true">▤</span>Entries</NavLink>
        <NavLink to="/new" className={({ isActive }) => `bottom-nav__add${isActive ? ' active' : ''}`}><span aria-hidden="true">＋</span>Add tree</NavLink>
        <NavLink to="/books" className={({ isActive }) => isActive ? 'active' : undefined}><span aria-hidden="true">▥</span>Books</NavLink>
      </nav>
    </div>
  );
}
