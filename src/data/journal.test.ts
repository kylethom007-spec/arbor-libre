import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureDefaultSite } from './db';
import { deleteTree, finalizeDraft, updateTreeIdentity } from './journal';
import { createId } from '../lib/ids';
import type { TreeDraft } from '../types';

describe('living journal transactions', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('creates only one default site during overlapping startup checks', async () => {
    const [first, second] = await Promise.all([ensureDefaultSite(), ensureDefaultSite()]);
    expect(first.id).toBe(second.id);
    expect(await db.sites.count()).toBe(1);
  });

  it('finalizes a draft with its initial history and preserves identity corrections', async () => {
    const site = await ensureDefaultSite();
    const now = new Date().toISOString();
    const draft: TreeDraft = {
      id: createId(), siteId: site.id, condition: 'monitor', identificationStatus: 'unknown',
      latitude: 32.84, longitude: -96.78, notes: 'Small dead branch', photos: [],
      createdAt: now, updatedAt: now,
    };
    await db.drafts.add(draft);
    const tree = await finalizeDraft(draft);
    expect(tree.displayNumber).toBe(1);
    expect(await db.observations.where('treeId').equals(tree.id).count()).toBe(1);
    expect(await db.drafts.count()).toBe(0);

    await updateTreeIdentity(tree, 'Bur oak', 'Quercus macrocarpa', 'confirmed');
    const history = await db.observations.where('treeId').equals(tree.id).toArray();
    expect(history).toHaveLength(2);
    // IndexedDB index order is not insertion order; select the event by type.
    expect(history.find((item) => item.type === 'identification')?.notes).toContain('Unknown');
    expect((await db.trees.get(tree.id))?.commonName).toBe('Bur oak');
  });

  it('deletes the complete record without reusing its friendly number', async () => {
    const site = await ensureDefaultSite();
    const now = new Date().toISOString();
    const firstDraft: TreeDraft = {
      id: createId(), siteId: site.id, condition: 'good', identificationStatus: 'unknown',
      photos: [], createdAt: now, updatedAt: now,
    };
    await db.drafts.add(firstDraft);
    const firstTree = await finalizeDraft(firstDraft);
    await deleteTree(firstTree.id);
    expect(await db.trees.count()).toBe(0);
    expect(await db.observations.count()).toBe(0);
    expect(await db.photos.count()).toBe(0);

    const secondDraft: TreeDraft = { ...firstDraft, id: createId() };
    await db.drafts.add(secondDraft);
    const secondTree = await finalizeDraft(secondDraft);
    expect(secondTree.displayNumber).toBe(2);
  });
});
