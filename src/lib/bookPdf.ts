import { db } from '../data/db';
import type { Condition, Observation, Site, Tree, TreePhoto } from '../types';

const TREES_PER_PAGE = 3;

/** Everything needed to render one tree without querying IndexedDB mid-page. */
export interface BookPdfEntry {
  tree: Tree;
  observations: Observation[];
  primaryPhoto?: TreePhoto;
}

export interface BookPdfData {
  book: Site;
  entries: BookPdfEntry[];
}

export interface BookPdfResult {
  blob: Blob;
  filename: string;
  pageCount: number;
  treeCount: number;
}

const COLORS = {
  forest: [23, 63, 42] as const,
  forestDark: [15, 46, 29] as const,
  moss: [70, 117, 82] as const,
  paper: [255, 254, 249] as const,
  cream: [243, 241, 232] as const,
  line: [215, 217, 205] as const,
  ink: [23, 35, 27] as const,
  muted: [99, 112, 103] as const,
  good: [36, 118, 75] as const,
  monitor: [155, 102, 0] as const,
  problem: [180, 60, 49] as const,
};

type PdfColor = readonly [number, number, number];

/**
 * Standard PDF fonts do not contain every Unicode glyph. Field notes often use
 * smart quotes copied from a phone, so normalize the common characters instead
 * of allowing a printed report to show empty squares.
 */
export function printableText(value: string | undefined): string {
  return (value ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, 'x')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\n]/g, '?');
}

function fileSlug(value: string): string {
  const slug = printableText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'tree-book';
}

function shortDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function treeTitle(tree: Tree): string {
  return tree.label || tree.commonName || `Tree ${tree.displayNumber}`;
}

/** Fit unpredictable field labels on one line and make truncation explicit. */
function ellipsizedText(
  doc: import('jspdf').jsPDF,
  value: string,
  maxWidth: number,
): string {
  const clean = printableText(value);
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let shortened = clean;
  while (shortened.length && doc.getTextWidth(`${shortened}...`) > maxWidth) {
    shortened = shortened.slice(0, -1);
  }
  return `${shortened.trimEnd()}...`;
}

function latestNote(observations: Observation[]): string {
  const note = [...observations]
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt))
    .find((observation) => observation.notes?.trim())
    ?.notes?.trim();
  return note || 'No issues or field notes recorded.';
}

/**
 * Read one Book and only its primary thumbnails. Full photographs remain in
 * IndexedDB: a 420 px thumbnail is sharp at this printed size and keeps a
 * several-hundred-tree report within phone-friendly memory limits.
 */
export async function loadBookPdfData(bookId: string): Promise<BookPdfData> {
  const [book, trees, observations] = await Promise.all([
    db.sites.get(bookId),
    db.trees.where('siteId').equals(bookId).toArray(),
    db.observations.where('siteId').equals(bookId).toArray(),
  ]);
  if (!book) throw new Error('That book no longer exists.');

  const orderedTrees = trees.sort((a, b) => a.displayNumber - b.displayNumber);
  const photoIds = orderedTrees
    .map((tree) => tree.primaryPhotoId)
    .filter((photoId): photoId is string => Boolean(photoId));
  const photos = photoIds.length ? await db.photos.bulkGet(photoIds) : [];
  const photoById = new Map(
    photos.filter((photo): photo is TreePhoto => Boolean(photo)).map((photo) => [photo.id, photo]),
  );
  const observationsByTree = new Map<string, Observation[]>();
  for (const observation of observations) {
    const group = observationsByTree.get(observation.treeId) ?? [];
    group.push(observation);
    observationsByTree.set(observation.treeId, group);
  }

  return {
    book,
    entries: orderedTrees.map((tree) => ({
      tree,
      observations: observationsByTree.get(tree.id) ?? [],
      primaryPhoto: tree.primaryPhotoId ? photoById.get(tree.primaryPhotoId) : undefined,
    })),
  };
}

function setFill(doc: import('jspdf').jsPDF, color: PdfColor): void {
  doc.setFillColor(color[0], color[1], color[2]);
}

function setDraw(doc: import('jspdf').jsPDF, color: PdfColor): void {
  doc.setDrawColor(color[0], color[1], color[2]);
}

function setText(doc: import('jspdf').jsPDF, color: PdfColor): void {
  doc.setTextColor(color[0], color[1], color[2]);
}

function drawPageBackground(doc: import('jspdf').jsPDF): void {
  setFill(doc, COLORS.cream);
  doc.rect(0, 0, 612, 792, 'F');
}

function drawFooter(
  doc: import('jspdf').jsPDF,
  bookName: string,
  pageNumber: number,
  pageCount: number,
): void {
  setDraw(doc, COLORS.line);
  doc.setLineWidth(0.7);
  doc.line(36, 758, 576, 758);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setText(doc, COLORS.muted);
  doc.text(`ARBOR LIBRE  |  ${printableText(bookName)}`, 36, 775);
  doc.text(`Page ${pageNumber} of ${pageCount}`, 576, 775, { align: 'right' });
}

function drawCover(
  doc: import('jspdf').jsPDF,
  data: BookPdfData,
  generatedAt: Date,
  pageCount: number,
): void {
  drawPageBackground(doc);
  setFill(doc, COLORS.forest);
  doc.rect(0, 0, 612, 214, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setCharSpace(1.8);
  setText(doc, [220, 235, 223]);
  doc.text('ARBOR LIBRE', 42, 50);
  doc.setCharSpace(0);
  doc.setFontSize(16);
  doc.text('TREE BOOK', 42, 92);
  doc.setFontSize(34);
  setText(doc, COLORS.paper);
  const bookLines = doc.splitTextToSize(printableText(data.book.name), 520) as string[];
  doc.text(bookLines.slice(0, 2), 42, 137, { lineHeightFactor: 1.05 });

  const counts: Record<Condition, number> = { good: 0, monitor: 0, problem: 0 };
  for (const entry of data.entries) counts[entry.tree.condition] += 1;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  setText(doc, COLORS.ink);
  doc.text(`${data.entries.length} ${data.entries.length === 1 ? 'tree entry' : 'tree entries'}`, 42, 270);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  setText(doc, COLORS.muted);
  doc.text(`Generated ${shortDate(generatedAt)} from records stored locally on this device.`, 42, 293);

  const summaries: Array<{ label: string; count: number; color: PdfColor }> = [
    { label: 'GOOD', count: counts.good, color: COLORS.good },
    { label: 'MONITOR', count: counts.monitor, color: COLORS.monitor },
    { label: 'PROBLEM', count: counts.problem, color: COLORS.problem },
  ];
  summaries.forEach((summary, index) => {
    const x = 42 + index * 178;
    setFill(doc, COLORS.paper);
    setDraw(doc, COLORS.line);
    doc.roundedRect(x, 330, 160, 92, 8, 8, 'FD');
    setFill(doc, summary.color);
    doc.circle(x + 22, 354, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    setText(doc, summary.color);
    doc.text(summary.label, x + 34, 357);
    doc.setFontSize(27);
    setText(doc, COLORS.ink);
    doc.text(String(summary.count), x + 18, 398);
  });

  setFill(doc, [228, 237, 229]);
  doc.roundedRect(42, 465, 516, 128, 10, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  setText(doc, COLORS.forest);
  doc.text('Living record', 62, 498);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  setText(doc, COLORS.ink);
  const description = 'Each tree keeps a stable identity while dated observations, photographs, condition changes, and field notes accumulate over time.';
  doc.text(doc.splitTextToSize(description, 470), 62, 524, { lineHeightFactor: 1.45 });

  doc.setFontSize(9);
  setText(doc, COLORS.muted);
  doc.text('Private field report - may contain photographs and precise locations.', 42, 698);
  drawFooter(doc, data.book.name, 1, pageCount);
}

function fitImage(
  sourceWidth: number,
  sourceHeight: number,
  boxWidth: number,
  boxHeight: number,
): { width: number; height: number } {
  const safeWidth = sourceWidth > 0 ? sourceWidth : boxWidth;
  const safeHeight = sourceHeight > 0 ? sourceHeight : boxHeight;
  const scale = Math.min(boxWidth / safeWidth, boxHeight / safeHeight);
  return { width: safeWidth * scale, height: safeHeight * scale };
}

async function drawPhoto(
  doc: import('jspdf').jsPDF,
  photo: TreePhoto | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<void> {
  setFill(doc, [226, 235, 223]);
  doc.roundedRect(x, y, width, height, 7, 7, 'F');
  if (!photo) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    setText(doc, COLORS.moss);
    doc.text('NO PHOTO', x + width / 2, y + height / 2 + 3, { align: 'center' });
    return;
  }

  // JPEG thumbnails are already compressed. Passing their bytes directly to
  // jsPDF avoids a second canvas decode/re-encode and the associated RAM spike.
  const bytes = new Uint8Array(await photo.thumbnailBlob.arrayBuffer());
  const format = photo.thumbnailBlob.type === 'image/png' ? 'PNG' : 'JPEG';
  const size = fitImage(photo.width, photo.height, width, height);
  const imageX = x + (width - size.width) / 2;
  const imageY = y + (height - size.height) / 2;
  doc.addImage(bytes, format, imageX, imageY, size.width, size.height, photo.id, 'FAST');
}

function drawConditionPill(
  doc: import('jspdf').jsPDF,
  condition: Condition,
  x: number,
  y: number,
): void {
  const label = condition === 'good' ? 'GOOD' : condition === 'monitor' ? 'MONITOR' : 'PROBLEM';
  const color = condition === 'good' ? COLORS.good : condition === 'monitor' ? COLORS.monitor : COLORS.problem;
  setFill(doc, color);
  const width = condition === 'monitor' ? 63 : 58;
  doc.roundedRect(x, y, width, 20, 10, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setText(doc, COLORS.paper);
  doc.text(label, x + width / 2, y + 13.5, { align: 'center' });
}

function drawLabelValue(
  doc: import('jspdf').jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, COLORS.moss);
  doc.text(label.toUpperCase(), x, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  setText(doc, COLORS.ink);
  doc.text(ellipsizedText(doc, value, maxWidth), x, y + 12);
}

async function drawEntryCard(
  doc: import('jspdf').jsPDF,
  entry: BookPdfEntry,
  y: number,
): Promise<void> {
  const { tree, observations, primaryPhoto } = entry;
  setFill(doc, COLORS.paper);
  setDraw(doc, COLORS.line);
  doc.setLineWidth(0.8);
  doc.roundedRect(36, y, 540, 210, 10, 10, 'FD');
  await drawPhoto(doc, primaryPhoto, 50, y + 18, 132, 112);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setText(doc, COLORS.moss);
  doc.text(`TREE ${tree.displayNumber}`, 202, y + 25);
  doc.setFontSize(17);
  setText(doc, COLORS.ink);
  doc.text(ellipsizedText(doc, treeTitle(tree), 280), 202, y + 47);
  drawConditionPill(doc, tree.condition, 494, y + 22);

  const commonName = tree.commonName || 'Unknown species';
  const scientificName = tree.scientificName || 'Not identified';
  drawLabelValue(doc, 'Species', commonName, 202, y + 72, 170);
  drawLabelValue(doc, 'Scientific name', scientificName, 390, y + 72, 160);

  const photoDate = primaryPhoto?.createdAt ? shortDate(primaryPhoto.createdAt) : shortDate(tree.createdAt);
  drawLabelValue(doc, primaryPhoto ? 'Photo date' : 'Recorded', photoDate, 202, y + 104, 100);
  drawLabelValue(doc, 'Last updated', shortDate(tree.updatedAt), 312, y + 104, 100);
  drawLabelValue(doc, 'History', `${observations.length} ${observations.length === 1 ? 'observation' : 'observations'}`, 422, y + 104, 120);

  const dbh = tree.dbhInches === undefined ? 'Not recorded' : `${tree.dbhInches} in DBH`;
  const location = tree.locationNote || (tree.latitude === undefined
    ? 'Location not recorded'
    : `${tree.latitude.toFixed(5)}, ${tree.longitude?.toFixed(5) ?? '?'}`);
  drawLabelValue(doc, 'Size', dbh, 50, y + 145, 125);
  drawLabelValue(doc, 'Location', location, 202, y + 145, 340);

  setFill(doc, [244, 246, 240]);
  doc.roundedRect(50, y + 165, 512, 32, 5, 5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, COLORS.moss);
  doc.text('LATEST NOTES', 60, y + 180);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  setText(doc, COLORS.ink);
  const notes = doc.splitTextToSize(printableText(latestNote(observations)), 390) as string[];
  const visibleNotes = notes.slice(0, 2);
  if (notes.length > 2) visibleNotes[1] = ellipsizedText(doc, `${visibleNotes[1]}...`, 390);
  doc.text(visibleNotes, 145, y + 177, { lineHeightFactor: 1.15 });
}

function drawEntryPageHeader(doc: import('jspdf').jsPDF, bookName: string): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  setText(doc, COLORS.moss);
  doc.text('ARBOR LIBRE', 36, 35);
  doc.setFontSize(14);
  setText(doc, COLORS.ink);
  doc.text(ellipsizedText(doc, bookName, 360), 576, 35, { align: 'right' });
}

/**
 * Produce printable US Letter pages entirely on the device. The cover is page
 * one; following pages contain exactly three stable-height entry cards so the
 * same PDF remains predictable on a phone screen, office printer, or email.
 */
export async function createBookPdf(
  data: BookPdfData,
  generatedAt = new Date(),
): Promise<BookPdfResult> {
  const { jsPDF } = await import('jspdf');
  const entryPageCount = Math.ceil(data.entries.length / TREES_PER_PAGE);
  const pageCount = 1 + entryPageCount;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter', compress: true });
  drawCover(doc, data, generatedAt, pageCount);

  for (let pageIndex = 0; pageIndex < entryPageCount; pageIndex += 1) {
    doc.addPage('letter', 'portrait');
    drawPageBackground(doc);
    drawEntryPageHeader(doc, data.book.name);
    const pageEntries = data.entries.slice(
      pageIndex * TREES_PER_PAGE,
      (pageIndex + 1) * TREES_PER_PAGE,
    );
    for (let cardIndex = 0; cardIndex < pageEntries.length; cardIndex += 1) {
      await drawEntryCard(doc, pageEntries[cardIndex], 56 + cardIndex * 226);
    }
    drawFooter(doc, data.book.name, pageIndex + 2, pageCount);
  }

  const date = generatedAt.toISOString().slice(0, 10);
  return {
    blob: doc.output('blob'),
    filename: `arbor-libre-${fileSlug(data.book.name)}-${date}.pdf`,
    pageCount,
    treeCount: data.entries.length,
  };
}

/** Keep the object URL alive just long enough for Chrome's download manager. */
export function downloadPdf(result: BookPdfResult): void {
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
