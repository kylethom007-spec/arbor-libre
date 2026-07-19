import JSZip from 'jszip';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureDefaultSite } from '../data/db';
import { finalizeDraft } from '../data/journal';
import { createId } from './ids';
import { createBackup, restoreBackup } from './backup';
import type { TreeDraft } from '../types';

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe('portable backup', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('includes exact restore JSON and readable CSV', async () => {
    const site = await ensureDefaultSite();
    const now = new Date().toISOString();
    const draft: TreeDraft = {
      id: createId(), siteId: site.id, identificationStatus: 'suggested',
      commonName: 'Bur oak', condition: 'good', notes: 'Healthy new growth',
      photos: [], createdAt: now, updatedAt: now,
    };
    await db.drafts.add(draft);
    await finalizeDraft(draft);

    const backup = await createBackup();
    // JSZip's Node path understands ArrayBuffer more consistently than jsdom's
    // browser Blob shim, while production downloads the original Blob directly.
    const zip = await JSZip.loadAsync(await readBlob(backup.blob));
    const manifest = JSON.parse(await zip.file('canopy-ledger.json')!.async('string')) as {
      product: string; trees: unknown[]; observations: unknown[];
    };
    expect(manifest.product).toBe('Arbor Libre');
    expect(manifest.trees).toHaveLength(1);
    expect(manifest.observations).toHaveLength(1);
    expect(await zip.file('trees.csv')!.async('string')).toContain('Bur oak');
    expect(await zip.file('README.txt')!.async('string')).toContain('coordinates');
  });

  it('still restores backups made under the Canopy Ledger name', async () => {
    const now = new Date().toISOString();
    const legacyBook = {
      id: createId(), name: 'Legacy field book', nextDisplayNumber: 1,
      createdAt: now, updatedAt: now,
    };
    const zip = new JSZip();
    zip.file('canopy-ledger.json', JSON.stringify({
      product: 'Canopy Ledger', version: 1, exportedAt: now,
      sites: [legacyBook], trees: [], observations: [], photos: [],
    }));
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const result = await restoreBackup(bytes as unknown as File);
    expect(result).toEqual({ trees: 0, photos: 0 });
    expect((await db.sites.get(legacyBook.id))?.name).toBe('Legacy field book');
  });
});
