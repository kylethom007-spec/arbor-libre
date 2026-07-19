import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../data/db';
import { createBookPdf, loadBookPdfData, printableText, type BookPdfData } from './bookPdf';
import type { Tree } from '../types';

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function sampleTree(displayNumber: number): Tree {
  const now = '2026-07-19T12:00:00.000Z';
  return {
    id: `tree-${displayNumber}`, siteId: 'book-1', displayNumber,
    commonName: displayNumber === 1 ? 'Bur oak' : undefined,
    scientificName: displayNumber === 1 ? 'Quercus macrocarpa' : undefined,
    identificationStatus: displayNumber === 1 ? 'confirmed' : 'unknown',
    condition: displayNumber === 4 ? 'problem' : 'good',
    createdAt: now, updatedAt: now,
  };
}

describe('printable Book PDF', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('normalizes phone punctuation for standard PDF fonts', () => {
    expect(printableText('Farmer’s “oak” — hybrid ×')).toBe("Farmer's \"oak\" - hybrid x");
  });

  it('creates a cover plus three-entry pages with a stable filename', async () => {
    const data: BookPdfData = {
      book: {
        id: 'book-1', name: 'Baylor Campus', nextDisplayNumber: 5,
        createdAt: '2026-07-19T12:00:00.000Z', updatedAt: '2026-07-19T12:00:00.000Z',
      },
      entries: [1, 2, 3, 4].map((displayNumber) => ({
        tree: sampleTree(displayNumber), observations: [],
      })),
    };

    const result = await createBookPdf(data, new Date('2026-07-19T18:00:00.000Z'));
    const header = new TextDecoder().decode((await readBlob(result.blob)).slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(result.pageCount).toBe(3);
    expect(result.treeCount).toBe(4);
    expect(result.filename).toBe('arbor-libre-baylor-campus-2026-07-19.pdf');
  });

  it('loads entries only from the requested Book', async () => {
    const now = '2026-07-19T12:00:00.000Z';
    await db.sites.bulkAdd([
      { id: 'book-1', name: 'North', createdAt: now, updatedAt: now },
      { id: 'book-2', name: 'South', createdAt: now, updatedAt: now },
    ]);
    await db.trees.bulkAdd([
      sampleTree(1),
      { ...sampleTree(2), id: 'other-tree', siteId: 'book-2' },
    ]);

    const data = await loadBookPdfData('book-1');
    expect(data.book.name).toBe('North');
    expect(data.entries.map((entry) => entry.tree.id)).toEqual(['tree-1']);
  });
});
