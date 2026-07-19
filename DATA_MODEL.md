# Arbor Libre data model

## Design principle: a tree is stable; observations accumulate

A physical tree receives one internal UUID and a friendly number within a site.
The tree record contains its current summary. Every visit creates an observation
that remains in the timeline. Updating the summary never deletes the observation
that caused it.

## Object stores

### `sites` (shown as Books)

A book separates unrelated collections such as a work property and a campus
survey. The internal `sites` name remains stable to avoid a needless database
migration.

- `id`: UUID
- `name`: human-readable name
- `nextDisplayNumber`: monotonic counter so deleted friendly numbers are not reused
- `createdAt`, `updatedAt`: ISO timestamps

### `trees`

- `id`: globally stable UUID used for backup merging
- `siteId`: parent site
- `displayNumber`: friendly site-local number such as Tree #014
- `label`: optional asset tag or nickname
- `commonName`, `scientificName`: optional; unknown trees are valid
- `identificationStatus`: `unknown`, `suggested`, or `confirmed`
- `condition`: `good`, `monitor`, or `problem`
- `latitude`, `longitude`, `locationAccuracyMeters`: optional GPS capture
- `locationCapturedAt`, `locationNote`: optional context
- `dbhInches`: optional trunk diameter measured 4.5 feet above grade
- `primaryPhotoId`: optional photograph used on cards
- `createdAt`, `updatedAt`: ISO timestamps

### `observations`

- `id`: UUID
- `treeId`, `siteId`: parent references
- `type`: initial, routine, identification, health, treatment, consultation,
  correction, or note
- `condition`: optional state observed during this visit
- `dbhInches`: optional measurement
- `notes`: field notes or deliberately pasted consultation text
- `source`: user, ChatGPT, arborist, lab, or other
- `observedAt`, `createdAt`: ISO timestamps

### `photos`

- `id`: UUID
- `treeId`, `observationId`: parent references
- `type`: whole, leaf, bark, fruit/flower, problem, or other
- `blob`: processed image stored locally
- `thumbnailBlob`: small card image
- `mimeType`, `width`, `height`, `createdAt`: display metadata

### `drafts`

Quick Capture drafts are stored after the first meaningful interaction. A draft
may contain processed image blobs so leaving the page cannot discard field work.
Finalization creates the tree, initial observation, and photos in one database
transaction, then removes the draft.

Permanent tree deletion removes the tree, its observations, and its photographs
in one transaction. The site's friendly-number counter never moves backward.

### `settings`

Small preferences such as the current site and last backup time. Settings never
contain an API key.

## Schema upgrades

Dexie schema versions are append-only. New versions must migrate existing data
rather than clearing the database. Every backup includes a schema version and
the import path rejects unsupported future versions instead of guessing.
