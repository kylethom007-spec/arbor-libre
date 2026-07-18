import { describe, expect, it } from 'vitest';
import { buildConsultationPrompt } from './consultation';
import type { Tree } from '../types';

const tree: Tree = {
  id: 'tree-1', siteId: 'site-1', displayNumber: 1,
  commonName: 'Bur oak', scientificName: 'Quercus macrocarpa',
  identificationStatus: 'suggested', condition: 'monitor',
  latitude: 32.8412, longitude: -96.7845, dbhInches: 18,
  createdAt: '2026-07-17T12:00:00.000Z', updatedAt: '2026-07-17T12:00:00.000Z',
};

describe('ChatGPT consultation prompt', () => {
  it('includes useful tree context but deliberately excludes coordinates', () => {
    const prompt = buildConsultationPrompt(tree, 'disease');
    expect(prompt).toContain('Bur oak');
    expect(prompt).toContain('18 inches');
    expect(prompt).not.toContain('32.8412');
    expect(prompt).not.toContain('-96.7845');
  });
});
