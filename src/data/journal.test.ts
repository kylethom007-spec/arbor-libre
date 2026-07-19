import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureDefaultSite } from './db';
import { createSite, deleteSite, deleteTree, finalizeDraft, renameSite, updateTreeIdentity } from './journal';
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

  it('deletes a book and all owned data, then selects a remaining book', async () => {
    const firstSite = await ensureDefaultSite();
    const doomedSite = await createSite('Duplicate site');
    const now = new Date().toISOString();
    const draft: TreeDraft = {
      id: createId(), siteId: doomedSite.id, condition: 'good', identificationStatus: 'unknown',
      photos: [], createdAt: now, updatedAt: now,
    };
    await db.drafts.add(draft);
    await finalizeDraft(draft);
    // Leave a second unfinished entry behind to verify that drafts cascade too.
    await db.drafts.add({ ...draft, id: createId() });

    const replacement = await deleteSite(doomedSite.id);
    expect(replacement.id).toBe(firstSite.id);
    expect(await db.sites.get(doomedSite.id)).toBeUndefined();
    expect(await db.trees.where('siteId').equals(doomedSite.id).count()).toBe(0);
    expect(await db.observations.where('siteId').equals(doomedSite.id).count()).toBe(0);
    expect(await db.drafts.where('siteId').equals(doomedSite.id).count()).toBe(0);
  });

  it('refuses to delete the final book', async () => {
    const onlySite = await ensureDefaultSite();
    await expect(deleteSite(onlySite.id)).rejects.toThrow('Create another book');
    expect(await db.sites.get(onlySite.id)).toBeDefined();
  });

  it('keeps the open book selected when a different book is deleted', async () => {
    const openBook = await ensureDefaultSite();
    const deletedBook = await createSite('Temporary survey');
    await db.settings.put({ key: 'current-site-id', value: openBook.id });

    const selectedAfterDelete = await deleteSite(deletedBook.id);
    expect(selectedAfterDelete.id).toBe(openBook.id);
    expect((await db.settings.get('current-site-id'))?.value).toBe(openBook.id);
  });

  it('renames books and blocks confusing duplicate names', async () => {
    const first = await ensureDefaultSite();
    const second = await createSite('Baylor');
    await expect(createSite('  baylor  ')).rejects.toThrow('already exists');
    await expect(renameSite(first.id, 'BAYLOR')).rejects.toThrow('already exists');

    const renamed = await renameSite(second.id, 'Baylor Campus');
    expect(renamed.name).toBe('Baylor Campus');
    expect((await db.sites.get(second.id))?.name).toBe('Baylor Campus');
  });
});
