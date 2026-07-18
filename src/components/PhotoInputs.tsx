import type { ChangeEvent } from 'react';

interface Props {
  idPrefix: string;
  disabled?: boolean;
  photoCount?: number;
  onFiles: (files: FileList | null) => Promise<void>;
}

/**
 * Mobile-safe camera and gallery controls.
 *
 * COMPATIBILITY: Android Chrome and iOS Safari are most reliable when a label
 * directly activates its file input. The earlier version called input.click()
 * from JavaScript and combined `capture` with `multiple`; some phones silently
 * ignored that combination. A camera capture is now one image, while gallery
 * selection is a separate multiple-file input.
 */
export function PhotoInputs({ idPrefix, disabled = false, photoCount = 0, onFiles }: Props) {
  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    // Capture the element before the async work. React's event currentTarget is
    // not guaranteed to remain populated after an await boundary.
    void onFiles(input.files).finally(() => { input.value = ''; });
  }

  const cameraId = `${idPrefix}-camera`;
  const galleryId = `${idPrefix}-gallery`;
  return (
    <div className="photo-actions">
      <input
        className="visually-hidden"
        id={cameraId}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        onChange={handleChange}
      />
      <label className="button button--camera" htmlFor={cameraId} aria-disabled={disabled}>
        <span aria-hidden="true">▣</span> Take photo
      </label>

      <input
        className="visually-hidden"
        id={galleryId}
        type="file"
        accept="image/*"
        multiple
        disabled={disabled}
        onChange={handleChange}
      />
      <label className="button button--secondary" htmlFor={galleryId} aria-disabled={disabled}>
        Choose photos{photoCount ? ` (${photoCount})` : ''}
      </label>
    </div>
  );
}
