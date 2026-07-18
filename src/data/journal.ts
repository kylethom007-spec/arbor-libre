import { db, setCurrentSiteId } from './db';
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
  const site: Site = { id: createId(), name: cleanName, createdAt: now, updatedAt: now };
  await db.sites.add(site);
  await setCurrentSiteId(site.id);
  return site;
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
    [db.trees, db.observations, db.photos, db.drafts],
    async () => {
      const existingTrees = await db.trees.where('siteId').equals(draft.siteId).toArray();
      const displayNumber =
        existingTrees.reduce((largest, tree) => Math.max(largest, tree.displayNumber), 0) + 1;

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
      await db.observations.add(observation);
      if (photos.length) await db.photos.bulkAdd(photos);
      await db.drafts.delete(draft.id);
      return tree;
    },
  );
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
