import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureDefaultSite } from './db';
import { finalizeDraft, updateTreeIdentity } from './journal';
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
    expect(history[1].notes).toContain('Unknown');
    expect((await db.trees.get(tree.id))?.commonName).toBe('Bur oak');
  });
});
