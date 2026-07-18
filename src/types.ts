/**
 * Shared data contracts for Canopy Ledger.
 *
 * WHY: The browser database, backup format, and React screens all use these
 * shapes. Keeping them in one file makes a schema change visible instead of
 * letting three slightly different ideas of a "tree" drift apart.
 */

export const CONDITIONS = ['good', 'monitor', 'problem'] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  good: 'Good',
  monitor: 'Monitor',
  problem: 'Problem',
};

export type IdentificationStatus = 'unknown' | 'suggested' | 'confirmed';

export type ObservationType =
  | 'initial'
  | 'routine'
  | 'identification'
  | 'health'
  | 'treatment'
  | 'consultation'
  | 'correction'
  | 'note';

export type ObservationSource = 'user' | 'chatgpt' | 'arborist' | 'lab' | 'other';

export type PhotoType = 'whole' | 'leaf' | 'bark' | 'fruit-flower' | 'problem' | 'other';

export interface Site {
  id: string;
  name: string;
  /** Never move backward; prevents a deleted friendly number being reused. */
  nextDisplayNumber?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Tree {
  id: string;
  siteId: string;
  displayNumber: number;
  label?: string;
  commonName?: string;
  scientificName?: string;
  identificationStatus: IdentificationStatus;
  condition: Condition;
  latitude?: number;
  longitude?: number;
  locationAccuracyMeters?: number;
  locationCapturedAt?: string;
  locationNote?: string;
  dbhInches?: number;
  primaryPhotoId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Observation {
  id: string;
  treeId: string;
  siteId: string;
  type: ObservationType;
  condition?: Condition;
  dbhInches?: number;
  notes?: string;
  source: ObservationSource;
  observedAt: string;
  createdAt: string;
}

export interface TreePhoto {
  id: string;
  treeId: string;
  observationId: string;
  type: PhotoType;
  blob: Blob;
  thumbnailBlob: Blob;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
}

/** A processed image can live in a draft before a permanent tree ID exists. */
export interface DraftPhoto {
  id: string;
  type: PhotoType;
  blob: Blob;
  thumbnailBlob: Blob;
  mimeType: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface TreeDraft {
  id: string;
  siteId: string;
  label?: string;
  commonName?: string;
  scientificName?: string;
  identificationStatus: IdentificationStatus;
  condition: Condition;
  latitude?: number;
  longitude?: number;
  locationAccuracyMeters?: number;
  locationCapturedAt?: string;
  locationNote?: string;
  dbhInches?: number;
  notes?: string;
  photos: DraftPhoto[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Settings are intentionally simple key/value records. They are not exported
 * wholesale because device preferences should not silently overwrite another
 * device during a journal restore.
 */
export interface AppSetting {
  key: string;
  value: unknown;
}

export interface LocationReading {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
}

export interface StorageReport {
  usageBytes?: number;
  quotaBytes?: number;
  isPersistent?: boolean;
}

export interface AddObservationInput {
  type: ObservationType;
  condition?: Condition;
  dbhInches?: number;
  notes?: string;
  source?: ObservationSource;
  observedAt?: string;
  photos?: DraftPhoto[];
}
