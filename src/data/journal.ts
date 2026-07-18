import { CURRENT_SITE_KEY, db, setCurrentSiteId } from './db';
import { createId } from '../lib/ids';
import type {
  AddObservationInput,
  DraftPhoto,
  Observation,
  Site,
  Tree,
  TreeDraft,
  TreePhoto,
} from '../types';

export async function createSite(name: string): Promise<Site> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('A site needs a name.');

  const now = new Date().toISOString();
  const site: Site = {
    id: createId(), name: cleanName, nextDisplayNumber: 1,
    createdAt: now, updatedAt: now,
  };
  await db.sites.add(site);
  await setCurrentSiteId(site.id);
  return site;
}

/**
 * Permanently remove one inventory and every record that belongs to it.
 *
 * WHY TRANSACTION: An inventory owns trees, observations, photographs, and
 * unfinished drafts. Deleting only the inventory row would strand invisible
 * data in IndexedDB. The active-inventory setting changes in the same commit,
 * so every screen immediately has a valid replacement inventory.
 *
 * WHY KEEP ONE: The rest of the app deliberately assumes there is always one
 * usable inventory. Requiring the user to create another before deleting the
 * last one keeps that contract simple and prevents an empty/broken shell.
 */
export async function deleteSite(siteId: string): Promise<Site> {
  return db.transaction(
    'rw',
    [db.sites, db.trees, db.observations, db.photos, db.drafts, db.settings],
    async () => {
      const site = await db.sites.get(siteId);
      if (!site) throw new Error('That inventory no longer exists.');

      const allSites = await db.sites.orderBy('createdAt').toArray();
      const replacement = allSites.find((candidate) => candidate.id !== siteId);
      if (!replacement) {
        throw new Error('Create another inventory before deleting the last one.');
      }

      const trees = await db.trees.where('siteId').equals(siteId).toArray();
      const treeIds = trees.map((tree) => tree.id);

      // Photos do not duplicate siteId, so remove them by the owning tree IDs.
      // Guard anyOf([]): an empty key list is not a useful IndexedDB query.
      if (treeIds.length) await db.photos.where('treeId').anyOf(treeIds).delete();
      await db.observations.where('siteId').equals(siteId).delete();
      await db.drafts.where('siteId').equals(siteId).delete();
      await db.trees.where('siteId').equals(siteId).delete();
      await db.sites.delete(siteId);
      await db.settings.put({ key: CURRENT_SITE_KEY, value: replacement.id });

      return replacement;
    },
  );
}

export async function saveDraft(draft: TreeDraft): Promise<void> {
  // WHY: put() is an upsert. Every meaningful field action can call saveDraft
  // without first asking whether the draft already exists.
  await db.drafts.put({ ...draft, updatedAt: new Date().toISOString() });
}

export async function getLatestDraft(siteId: string): Promise<TreeDraft | undefined> {
  const rows = await db.drafts.where('siteId').equals(siteId).toArray();
  // Dexie's reverse() only applies to an indexed cursor. `updatedAt` is not part
  // of this query's cursor, so sort explicitly to make "latest" unambiguous.
  return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function discardDraft(draftId: string): Promise<void> {
  await db.drafts.delete(draftId);
}

function cleanOptionalText(value?: string): string | undefined {
  const cleaned = value?.trim();
  return cleaned ? cleaned : undefined;
}

function permanentPhoto(
  draftPhoto: DraftPhoto,
  treeId: string,
  observationId: string,
): TreePhoto {
  return { ...draftPhoto, treeId, observationId };
}

/**
 * Convert a recoverable Quick Capture draft into a permanent living record.
 *
 * WHY TRANSACTION: A tree without its initial observation (or half of its
 * photographs) is confusing and hard to repair. IndexedDB commits all of these
 * writes together or none of them.
 */
export async function finalizeDraft(draft: TreeDraft): Promise<Tree> {
  return db.transaction(
    'rw',
    [db.sites, db.trees, db.observations, db.photos, db.drafts],
    async () => {
      const existingTrees = await db.trees.where('siteId').equals(draft.siteId).toArray();
      const site = await db.sites.get(draft.siteId);
      if (!site) throw new Error('The selected site no longer exists.');
      const largestExisting = existingTrees.reduce(
        (largest, tree) => Math.max(largest, tree.displayNumber), 0,
      );
      const displayNumber = Math.max(largestExisting + 1, site.nextDisplayNumber ?? 1);

      const now = new Date().toISOString();
      const treeId = createId();
      const observationId = createId();
      const photos = draft.photos.map((photo) => permanentPhoto(photo, treeId, observationId));

      const tree: Tree = {
        id: treeId,
        siteId: draft.siteId,
        displayNumber,
        label: cleanOptionalText(draft.label),
        commonName: cleanOptionalText(draft.commonName),
        scientificName: cleanOptionalText(draft.scientificName),
        identificationStatus: draft.identificationStatus,
        condition: draft.condition,
        latitude: draft.latitude,
        longitude: draft.longitude,
        locationAccuracyMeters: draft.locationAccuracyMeters,
        locationCapturedAt: draft.locationCapturedAt,
        locationNote: cleanOptionalText(draft.locationNote),
        dbhInches: draft.dbhInches,
        primaryPhotoId: photos[0]?.id,
        createdAt: now,
        updatedAt: now,
      };

      const observation: Observation = {
        id: observationId,
        treeId,
        siteId: draft.siteId,
        type: 'initial',
        condition: draft.condition,
        dbhInches: draft.dbhInches,
        notes: cleanOptionalText(draft.notes),
        source: 'user',
        observedAt: now,
        createdAt: now,
      };

      await db.trees.add(tree);
      await db.sites.update(site.id, {
        nextDisplayNumber: displayNumber + 1,
        updatedAt: now,
      });
      await db.observations.add(observation);
      if (photos.length) await db.photos.bulkAdd(photos);
      await db.drafts.delete(draft.id);
      return tree;
    },
  );
}

/**
 * Permanently remove one tree and everything owned by it.
 *
 * WHY TRANSACTION: Tree, observations, and photos are one logical record. A
 * partial delete would leave invisible photos consuming space or orphaned
 * history. The site's number counter advances before deletion so "Tree 2"
 * cannot later refer to a different physical tree.
 */
export async function deleteTree(treeId: string): Promise<void> {
  await db.transaction('rw', [db.sites, db.trees, db.observations, db.photos], async () => {
    const tree = await db.trees.get(treeId);
    if (!tree) return;
    const site = await db.sites.get(tree.siteId);
    if (site) {
      await db.sites.update(site.id, {
        nextDisplayNumber: Math.max(site.nextDisplayNumber ?? 1, tree.displayNumber + 1),
        updatedAt: new Date().toISOString(),
      });
    }
    await db.observations.where('treeId').equals(tree.id).delete();
    await db.photos.where('treeId').equals(tree.id).delete();
    await db.trees.delete(tree.id);
  });
}

/** Add a dated observation and refresh only the tree's current summary fields. */
export async function addObservation(
  tree: Tree,
  input: AddObservationInput,
): Promise<Observation> {
  return db.transaction('rw', [db.trees, db.observations, db.photos], async () => {
    const now = new Date().toISOString();
    const observation: Observation = {
      id: createId(),
      treeId: tree.id,
      siteId: tree.siteId,
      type: input.type,
      condition: input.condition,
      dbhInches: input.dbhInches,
      notes: cleanOptionalText(input.notes),
      source: input.source ?? 'user',
      observedAt: input.observedAt ?? now,
      createdAt: now,
    };

    const photos = (input.photos ?? []).map((photo) =>
      permanentPhoto(photo, tree.id, observation.id),
    );

    await db.observations.add(observation);
    if (photos.length) await db.photos.bulkAdd(photos);

    const changes: Partial<Tree> = { updatedAt: now };
    if (input.condition) changes.condition = input.condition;
    if (input.dbhInches !== undefined) changes.dbhInches = input.dbhInches;
    if (!tree.primaryPhotoId && photos[0]) changes.primaryPhotoId = photos[0].id;
    await db.trees.update(tree.id, changes);

    return observation;
  });
}

export async function updateTreeIdentity(
  tree: Tree,
  commonName: string,
  scientificName: string,
  status: Tree['identificationStatus'],
): Promise<void> {
  const now = new Date().toISOString();
  const oldIdentity = tree.commonName || tree.scientificName || 'Unknown';
  const newIdentity = commonName.trim() || scientificName.trim() || 'Unknown';

  await db.transaction('rw', [db.trees, db.observations], async () => {
    await db.trees.update(tree.id, {
      commonName: cleanOptionalText(commonName),
      scientificName: cleanOptionalText(scientificName),
      identificationStatus: status,
      updatedAt: now,
    });

    // WHY: Identification corrections are part of the living history. The old
    // name remains visible instead of disappearing through a silent edit.
    if (oldIdentity !== newIdentity || tree.identificationStatus !== status) {
      await db.observations.add({
        id: createId(),
        treeId: tree.id,
        siteId: tree.siteId,
        type: 'identification',
        notes: `Identification updated from “${oldIdentity}” to “${newIdentity}” (${status}).`,
        source: 'user',
        observedAt: now,
        createdAt: now,
      });
    }
  });
}
