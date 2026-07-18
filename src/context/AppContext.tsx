import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db, ensureDefaultSite, setCurrentSiteId } from '../data/db';
import type { Site } from '../types';

interface AppContextValue {
  currentSite: Site | null;
  sites: Site[];
  loading: boolean;
  refreshSites: () => Promise<void>;
  chooseSite: (siteId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Hold the active inventory in one place so every screen agrees on its scope. */
export function AppProvider({ children }: { children: ReactNode }) {
  const [currentSite, setCurrentSite] = useState<Site | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);

  async function refreshSites(): Promise<void> {
    const rows = await db.sites.orderBy('createdAt').toArray();
    setSites(rows);
    if (currentSite) setCurrentSite(rows.find((row) => row.id === currentSite.id) ?? null);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const site = await ensureDefaultSite();
      const rows = await db.sites.orderBy('createdAt').toArray();
      if (!cancelled) {
        setCurrentSite(site);
        setSites(rows);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function chooseSite(siteId: string): Promise<void> {
    await setCurrentSiteId(siteId);
    const site = await db.sites.get(siteId);
    if (site) setCurrentSite(site);
  }

  const value = useMemo(
    () => ({ currentSite, sites, loading, refreshSites, chooseSite }),
    [currentSite, sites, loading],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
