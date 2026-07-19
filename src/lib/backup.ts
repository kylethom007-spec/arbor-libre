import JSZip from 'jszip';
import { db, setLastBackupAt } from '../data/db';
import type { Observation, Site, Tree, TreePhoto } from '../types';

const BACKUP_VERSION = 1;

/** JSON cannot contain Blob bytes, so the manifest points to image files in the ZIP. */
interface PhotoManifest extends Omit<TreePhoto, 'blob' | 'thumbnailBlob'> {
  imagePath: string;
  thumbnailPath: string;
}

interface BackupManifest {
  // Accept the original product name forever so field backups made before the
  // Arbor Libre rename remain restorable.
  product: 'Canopy Ledger' | 'Arbor Libre';
  version: number;
  exportedAt: string;
  sites: Site[];
  trees: Tree[];
  observations: Observation[];
  photos: PhotoManifest[];
}

function csvCell(value: unknown): string {
  // CSV injection guard: spreadsheet apps can treat leading =, +, -, or @ as
  // formulas. A leading apostrophe makes exported field notes inert.
  let text = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function treeCsv(trees: Tree[], sites: Site[]): string {
  const siteNames = new Map(sites.map((site) => [site.id, site.name]));
  const headings = [
    'site', 'tree_number', 'label', 'common_name', 'scientific_name',
    'identification_status', 'condition', 'latitude', 'longitude',
    'gps_accuracy_meters', 'dbh_inches', 'created_at', 'updated_at',
  ];
  const rows = trees.map((tree) => [
    siteNames.get(tree.siteId), tree.displayNumber, tree.label, tree.commonName,
    tree.scientificName, tree.identificationStatus, tree.condition, tree.latitude,
    tree.longitude, tree.locationAccuracyMeters, tree.dbhInches, tree.createdAt, tree.updatedAt,
  ]);
  return [headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

function observationCsv(observations: Observation[]): string {
  const headings = [
    'observation_id', 'tree_id', 'type', 'condition', 'dbh_inches', 'notes',
    'source', 'observed_at', 'created_at',
  ];
  const rows = observations.map((item) => [
    item.id, item.treeId, item.type, item.condition, item.dbhInches, item.notes,
    item.source, item.observedAt, item.createdAt,
  ]);
  return [headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

/** Build one portable ZIP containing exact restore data, readable CSV, and photos. */
export async function createBackup(): Promise<{ blob: Blob; filename: string }> {
  const [sites, trees, observations, photos] = await Promise.all([
    db.sites.toArray(),
    db.trees.toArray(),
    db.observations.toArray(),
    db.photos.toArray(),
  ]);

  const zip = new JSZip();
  const photoManifest: PhotoManifest[] = [];
  for (const photo of photos) {
    const imagePath = `photos/${photo.id}.jpg`;
    const thumbnailPath = `thumbnails/${photo.id}.jpg`;
    zip.file(imagePath, photo.blob);
    zip.file(thumbnailPath, photo.thumbnailBlob);
    const { blob: _blob, thumbnailBlob: _thumbnail, ...metadata } = photo;
    photoManifest.push({ ...metadata, imagePath, thumbnailPath });
  }

  const exportedAt = new Date().toISOString();
  const manifest: BackupManifest = {
    product: 'Arbor Libre',
    version: BACKUP_VERSION,
    exportedAt,
    sites,
    trees,
    observations,
    photos: photoManifest,
  };
  zip.file('canopy-ledger.json', JSON.stringify(manifest, null, 2));
  zip.file('trees.csv', treeCsv(trees, sites));
  zip.file('observations.csv', observationCsv(observations));
  zip.file(
    'README.txt',
    'Arbor Libre backup\n\nKeep this ZIP private: it can contain precise tree coordinates and photographs.\nUse Settings > Restore backup inside Arbor Libre to restore the complete collection.\n',
  );

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  await setLastBackupAt(exportedAt);
  const date = exportedAt.slice(0, 10);
  return { blob, filename: `arbor-libre-backup-${date}.zip` };
}

/** Use an object URL only long enough to hand the generated file to the browser. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function assertManifest(value: unknown): asserts value is BackupManifest {
  if (!value || typeof value !== 'object') throw new Error('The backup manifest is missing.');
  const candidate = value as Partial<BackupManifest>;
  if (!['Canopy Ledger', 'Arbor Libre'].includes(candidate.product ?? '') || candidate.version !== BACKUP_VERSION) {
    throw new Error('This is not a supported Arbor Libre backup.');
  }
  if (!Array.isArray(candidate.sites) || !Array.isArray(candidate.trees) ||
      !Array.isArray(candidate.observations) || !Array.isArray(candidate.photos)) {
    throw new Error('The backup is incomplete.');
  }
}

/**
 * Merge a backup by stable IDs. Existing matching records are updated; records
 * absent from the ZIP are never deleted. This is safer than a surprise replace.
 */
export async function restoreBackup(file: File): Promise<{ trees: number; photos: number }> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('canopy-ledger.json');
  if (!manifestFile) throw new Error('The ZIP does not contain canopy-ledger.json.');
  const parsed: unknown = JSON.parse(await manifestFile.async('string'));
  assertManifest(parsed);

  const photos: TreePhoto[] = [];
  for (const metadata of parsed.photos) {
    const image = zip.file(metadata.imagePath);
    const thumbnail = zip.file(metadata.thumbnailPath);
    if (!image || !thumbnail) throw new Error(`Photo ${metadata.id} is missing from the ZIP.`);
    const { imagePath: _imagePath, thumbnailPath: _thumbnailPath, ...record } = metadata;
    photos.push({
      ...record,
      blob: await image.async('blob'),
      thumbnailBlob: await thumbnail.async('blob'),
    });
  }

  // One transaction prevents a failed photo from leaving a half-restored journal.
  await db.transaction('rw', [db.sites, db.trees, db.observations, db.photos], async () => {
    await db.sites.bulkPut(parsed.sites);
    await db.trees.bulkPut(parsed.trees);
    await db.observations.bulkPut(parsed.observations);
    if (photos.length) await db.photos.bulkPut(photos);
  });
  return { trees: parsed.trees.length, photos: photos.length };
}
