# Arbor Libre architecture

This document explains *why* the application is shaped this way. Source files
also contain `WHY`, `PRIVACY`, and `COMPATIBILITY` comments beside decisions that
would otherwise look arbitrary six months from now.

## One app, three deliberate boundaries

1. **Kiowa serves static application files.** It does not receive tree records.
2. **The browser owns the books.** IndexedDB stores sites (shown as books), trees,
   observations, drafts, and photographs on the user's device.
3. **External services open only after a user action.** Maps and ChatGPT are
   ordinary outbound links, not embedded trackers or background integrations.

This arrangement keeps the app useful if the server, a map provider, or an AI
service is unavailable. It also allows a public website without requiring a
multi-tenant database or asking users to trust a new account system.

## Application layers

- `src/data`: IndexedDB schema and transactional journal operations.
- `src/lib`: browser-facing utilities for images, GPS, maps, backups, and AI
  handoff prompts, plus printable Book reports.
- `src/components`: reusable fat-thumb field controls.
- `src/pages`: complete screens and user workflows.
- `public/sw.js`: application-shell caching only. It never accesses journal data.

## Routing and hosting

The app uses hash routes (`/#/tree/...`). Hash routing avoids requiring Apache
rewrite rules and makes the compiled `dist/` folder portable. Vite uses relative
asset paths so the build can live at a root domain or within a subdirectory.

The real deployment must eventually use one stable HTTPS origin. IndexedDB is
scoped to the exact origin, so moving domains requires an export from the old
origin and an import into the new one.

## Offline behavior

The service worker caches the interface and compiled assets. IndexedDB is
already local. GPS may still depend on device conditions, while Google Maps and
ChatGPT require a network connection. None of those failures blocks browsing or
adding a journal entry.

## Why external AI instead of an API

An API would require a secret-bearing backend, authentication, rate limiting,
cost controls, and a disclosure path for uploaded photographs. Version one
instead prepares a clear consultation prompt and opens the user's own ChatGPT.
The user decides which images to upload and what response, if any, to paste back
into the journal.

## Browser strategy

Android/Chrome is the primary field target. Essential features use broadly
available standards: IndexedDB, file inputs, Geolocation, service workers, and
downloadable blobs. Optional conveniences such as custom installation prompts
and file sharing use feature detection and always retain a manual fallback.

## Human reports versus recovery backups

The ZIP backup remains the complete machine-readable recovery format for every
Book on a device. A Book PDF is a separate human-readable snapshot: it contains
a summary cover and three tree entries per page. PDF pages use the existing
420-pixel thumbnails instead of full photographs so a large Book can be created
without unnecessarily decoding or duplicating multi-megabyte images. The PDF
engine is loaded only after the user requests a report.
