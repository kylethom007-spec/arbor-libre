# Arbor Libre

Arbor Libre is a private, local-first progressive web app for creating a
living record of physical trees. It is designed for real field use on
Android/Chrome first, with iPhone/Safari compatibility through progressive
enhancement.

## Product promise

- Tree records, photographs, coordinates, and history stay in the browser's
  IndexedDB database.
- The app contains no account system, analytics, advertising, or automatic
  cloud synchronization.
- Google Maps receives coordinates only when the user presses a Maps button.
- ChatGPT receives information only when the user deliberately copies a prompt
  and uploads selected photographs in their own ChatGPT session.
- Printable Book PDFs and complete backup ZIPs are generated locally and leave
  the device only through a download the user requests.
- The journal works offline after the application shell has been cached.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

The production build is the static `dist/` directory. Copy that directory to a
stable HTTPS origin. Read `ARCHITECTURE.md` and `DATA_MODEL.md` before changing
storage or privacy behavior.

## Proof-of-concept field path

1. Open the app on the final HTTPS address and install it from Chrome's
   **Install app** / **Add to Home screen** command.
2. Create a book such as `Baylor` from the **Books** screen.
3. Press **Add tree**, take a whole-tree photo, capture GPS, select Good,
   Monitor, or Problem, and save. An unknown identity is valid.
4. Reopen the tree and add a dated observation. The original entry remains in
   its timeline.
5. Open its opt-in Google Maps, satellite, or walking link when location is
   useful.
6. Use Ask ChatGPT to copy a privacy-limited prompt. Paste it into the user's
   own chat and upload selected photographs manually; optionally paste the
   useful result back as a dated consultation.
7. Download a polished, three-entries-per-page PDF from the **Books** screen.
8. Download the ZIP backup from Settings. It contains complete JSON restore
   data, readable CSV files, and photographs.

## Phone notes

- **Android/Chrome is the primary field target.** Camera, one-shot GPS,
  IndexedDB, offline installation, ZIP download, and restore use standard
  browser features.
- **iPhone/Safari remains supported.** Installation uses Share → Add to Home
  Screen instead of Chrome's prompt. iOS may manage storage more aggressively,
  so regular downloaded backups matter even more.
- Serve the production folder over HTTPS. Browsers normally refuse GPS and
  service-worker installation on an insecure public address.

## Deployment checklist

- Choose the permanent origin before collecting real records. Browser storage
  belongs to the exact origin; changing domains does not move the journal.
- Upload the *contents* of `dist/`, retaining the `assets/` and `icons/`
  folders.
- Verify `manifest.webmanifest`, both PNG icons, and `sw.js` return HTTP 200.
- On a real phone, save a test tree, close the app, enable airplane mode, reopen
  it, add a note, then export and restore a backup on a clean test browser.
- Do not add analytics, map embeds, or automatic uploads while claiming the
  current no-tracking model.

## Field UI rules

- Primary controls are at least 56 CSS pixels tall.
- Buttons use text labels; meaning never depends on a tiny icon or color alone.
- A tree can be saved without a known species or successful GPS capture.
- Drafts save as the user works so a phone call or accidental navigation does
  not erase field input.
- `Good`, `Monitor`, and `Problem` are observations, not formal risk ratings.

## Build Week provenance

This project was created during OpenAI Build Week with Codex and GPT-5.6. Its
source, architecture notes, data model, tests, and commit history document the
decisions made during the build.
