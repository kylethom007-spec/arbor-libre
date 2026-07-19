# Arbor Libre privacy model

This statement describes the proof-of-concept as shipped. It must be reviewed
if hosting, analytics, AI, or synchronization behavior changes.

## What the app stores

Arbor Libre stores books, tree records, observations, photographs, optional
GPS coordinates, and unfinished drafts in IndexedDB inside the current browser
profile. It also caches the static application interface for offline use.

There is no Arbor Libre account, server database, analytics script,
advertising identifier, or background location process. Kiowa serves the app
files but does not receive the journal through application code.

## User-directed external actions

- A Google Maps, satellite, or walking link contains the chosen tree's
  coordinates. Google receives that link only after the user taps it.
- An Ask ChatGPT action copies a prompt that omits precise coordinates and opens
  ChatGPT. Arbor Libre does not send the prompt or photographs. The user
  decides what to paste and upload in their own session.
- Backup ZIPs and printable Book PDFs are created locally and passed to the
  browser's download system. The user decides where to store or share them.

Those external services have their own privacy terms. Leaving Arbor Libre is
visually and deliberately initiated by the user.

## Photograph handling

Selected photographs are decoded and re-encoded in the browser. This reduces
their dimensions for field-journal use and strips hidden EXIF metadata. The
tree's optional coordinate is stored as a visible database field instead of
remaining hidden inside an image.

## Limits users should understand

“Local-first” is not the same as an encrypted vault. Anyone with access to the
unlocked browser profile, an exported ZIP, or a Book PDF may be able to read
the journal.
Clearing site data, losing a device, uninstalling a browser, or operating-system
storage cleanup can remove local records. Users should download private backups
regularly and store them appropriately.
