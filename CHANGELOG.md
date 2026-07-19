# Arbor Libre changelog

## 0.3.0 — 2026-07-19

- Added a polished, human-readable PDF download for each individual Book.
- Added a summary cover with Good, Monitor, and Problem counts.
- Printed three tree entries per page with photographs, dates, species,
  condition, DBH, location, observation count, and latest notes.
- Used stored thumbnails in reports to limit PDF size and phone memory use.
- Kept the complete multi-Book ZIP backup and restore format unchanged.
- Loaded the PDF engine only when requested and advanced the offline cache.

## 0.2.0 — 2026-07-19

- Renamed the user-facing product to Arbor Libre.
- Replaced Nearby in the primary navigation with a first-class Books screen.
- Changed the main navigation to Entries, Add tree, and Books.
- Added book creation, selection, renaming, tree counts, and safe deletion.
- Prevented duplicate book names that differ only by capitalization or spaces.
- Moved book management out of Settings and clarified observations versus tree
  entries throughout the interface.
- Kept older Canopy Ledger backup files compatible with Arbor Libre restore.
- Advanced the offline application cache for installed-phone updates.

## 0.1.3 — 2026-07-18

- Added safe deletion for duplicate or unwanted inventories in Settings.
- Inventory deletion removes its trees, observations, photos, and unfinished
  drafts together in one IndexedDB transaction.
- Automatically selects a remaining inventory and prevents deletion of the
  final inventory.

## 0.1.2 — 2026-07-17

- Added permanent tree deletion behind an explicit second confirmation.
- Delete now removes the tree, its complete observation history, and its photos
  in one IndexedDB transaction.
- Prevented deleted friendly tree numbers from being reused.

## 0.1.1 — 2026-07-17

- Fixed Android camera activation by connecting visible labels directly to
  native file inputs.
- Separated single-image camera capture from multiple-image gallery selection.
- Applied the same mobile-safe controls to new-tree and follow-up observations.
- Added a regression test for the `capture` and `multiple` input attributes.
- Advanced the offline shell cache so installed phones receive the update.

## 0.1.0 — 2026-07-17

- First field-test release: local IndexedDB journal, photos, GPS, condition,
  observations, nearby trees, Maps handoff, ChatGPT handoff, and ZIP backup.
