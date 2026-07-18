import type { Tree } from '../types';

export type ConsultationPurpose = 'identify' | 'disease' | 'treatment';

const PURPOSE_INSTRUCTIONS: Record<ConsultationPurpose, string> = {
  identify:
    'Identify this tree. Return the top candidates, confidence, distinguishing evidence, and the next photograph or observation needed to separate them.',
  disease:
    'Investigate a possible tree health problem. Separate observations from hypotheses, provide a short differential, and say what additional evidence or professional testing is needed.',
  treatment:
    'Discuss possible treatment approaches. Do not assume a diagnosis. Prefer integrated pest management and authoritative extension, USDA, ISA, or product-label sources.',
};

/** Build a useful prompt without silently including precise coordinates. */
export function buildConsultationPrompt(tree: Tree, purpose: ConsultationPurpose): string {
  const identity = tree.commonName || tree.scientificName || 'Unknown tree';
  const lines = [
    'I am maintaining a living field journal for a physical tree.',
    PURPOSE_INSTRUCTIONS[purpose],
    '',
    `Current identification: ${identity}`,
    tree.scientificName ? `Scientific name on record: ${tree.scientificName}` : undefined,
    `Identification status: ${tree.identificationStatus}`,
    `Current field condition: ${tree.condition}`,
    tree.dbhInches ? `Trunk diameter (DBH): ${tree.dbhInches} inches` : undefined,
    tree.locationNote ? `General location note: ${tree.locationNote}` : undefined,
    `Record created: ${new Date(tree.createdAt).toLocaleDateString()}`,
    '',
    'I will upload the photographs myself. Treat photographic conclusions as preliminary, state uncertainty plainly, cite authoritative sources, and flag when a certified arborist or laboratory diagnosis is warranted.',
  ];

  return lines.filter((line): line is string => line !== undefined).join('\n');
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // COMPATIBILITY: Fallback for older Safari or a locally served test page.
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  if (!copied) throw new Error('Copy failed. Select and copy the prompt manually.');
}
