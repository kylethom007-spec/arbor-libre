import Dexie, { type Table } from 'dexie';
import type {
  AppSetting,
  Observation,
  Site,
  Tree,
  TreeDraft,
  TreePhoto,
} from '../types';
import { createId } from '../lib/ids';

/**
 * The single browser database for Canopy Ledger.
 *
 * WHY DEXIE: IndexedDB is the correct browser-native storage engine, but its raw
 * event API makes transactions and schema upgrades noisy. Dexie is a thin,
 * well-tested wrapper; data still lives in ordinary IndexedDB and remains
 * exportable without Dexie.
 */
export class CanopyDatabase extends Dexie {
  sites!: Table<Site, string>;
  trees!: Table<Tree, string>;
  observations!: Table<Observation, string>;
  photos!: Table<TreePhoto, string>;
  drafts!: Table<TreeDraft, string>;
  settings!: Table<AppSetting, string>;

  constructor(databaseName = 'canopy-ledger') {
    super(databaseName);

    /**
     * MIGRATION RULE: Never modify an old version after release. Add version(2),
     * version(3), and explicit upgrade code so an app update cannot erase a real
     * field journal.
     */
    this.version(1).stores({
      sites: '&id,name,createdAt,updatedAt',
      trees:
        '&id,siteId,displayNumber,label,commonName,scientificName,condition,createdAt,updatedAt,[siteId+displayNumber]',
      observations: '&id,treeId,siteId,type,condition,observedAt,createdAt',
      photos: '&id,treeId,observationId,type,createdAt',
      drafts: '&id,siteId,updatedAt',
      settings: '&key',
    });
  }
}

export const db = new CanopyDatabase();

// Exported for the inventory-delete transaction. Keeping the selected-site
// pointer in the same transaction as the deletion prevents Settings from ever
// pointing at an inventory that no longer exists.
export const CURRENT_SITE_KEY = 'current-site-id';
const LAST_BACKUP_KEY = 'last-backup-at';

/** Ensure first launch has one usable site instead of presenting setup friction. */
export async function ensureDefaultSite(): Promise<Site> {
  // Keep first-launch lookup and creation in one serialized transaction. React
  // development mode deliberately mounts twice; this prevents two "My Trees"
  // sites if those startup checks overlap.
  return db.transaction('rw', db.sites, db.settings, async () => {
    const currentSiteId = await getSetting<string>(CURRENT_SITE_KEY);
    if (currentSiteId) {
      const current = await db.sites.get(currentSiteId);
      if (current) return current;
    }

    const firstExisting = await db.sites.orderBy('createdAt').first();
    if (firstExisting) {
      await db.settings.put({ key: CURRENT_SITE_KEY, value: firstExisting.id });
      return firstExisting;
    }

    const now = new Date().toISOString();
    const site: Site = {
      id: createId(), name: 'My Trees', nextDisplayNumber: 1,
      createdAt: now, updatedAt: now,
    };
    await db.sites.add(site);
    await db.settings.put({ key: CURRENT_SITE_KEY, value: site.id });
    return site;
  });
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const record = await db.settings.get(key);
  return record?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

export async function getCurrentSiteId(): Promise<string> {
  const site = await ensureDefaultSite();
  return site.id;
}

export async function setCurrentSiteId(siteId: string): Promise<void> {
  const exists = await db.sites.get(siteId);
  if (!exists) throw new Error('Cannot select a site that does not exist.');
  await setSetting(CURRENT_SITE_KEY, siteId);
}

export async function setLastBackupAt(isoTimestamp: string): Promise<void> {
  await setSetting(LAST_BACKUP_KEY, isoTimestamp);
}

export async function getLastBackupAt(): Promise<string | undefined> {
  return getSetting<string>(LAST_BACKUP_KEY);
}
