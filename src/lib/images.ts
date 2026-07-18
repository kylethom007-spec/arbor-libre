import { createId } from './ids';
import type { DraftPhoto, PhotoType } from '../types';

const JOURNAL_MAX_EDGE = 2_560;
const THUMBNAIL_MAX_EDGE = 420;

interface DrawableImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
}

async function loadDrawable(file: File): Promise<DrawableImage> {
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  }

  // COMPATIBILITY: Older Safari versions use an HTMLImageElement fallback.
  const objectUrl = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('The selected image could not be decoded.'));
    element.src = objectUrl;
  });
  // Keep the object URL alive until both canvases finish drawing. Revoking it
  // immediately after `load` works in Chrome but has raced in older WebKit.
  return {
    source: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    close: () => URL.revokeObjectURL(objectUrl),
  };
}

function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The image could not be saved.'))),
      'image/jpeg',
      quality,
    );
  });
}

async function renderImage(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  maxEdge: number,
  quality: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const size = fitWithin(sourceWidth, sourceHeight, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('This browser cannot process photographs.');

  // White is safer than black when a rare transparent source image is supplied.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(source, 0, 0, size.width, size.height);
  return { blob: await canvasBlob(canvas, quality), ...size };
}

/**
 * Create a journal-sized copy and thumbnail.
 *
 * PRIVACY: Re-encoding through canvas strips hidden EXIF metadata. GPS is stored
 * explicitly in the tree record, where the user can see and control it.
 */
export async function processPhoto(file: File, type: PhotoType = 'other'): Promise<DraftPhoto> {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
  const drawable = await loadDrawable(file);
  try {
    const full = await renderImage(
      drawable.source,
      drawable.width,
      drawable.height,
      JOURNAL_MAX_EDGE,
      0.86,
    );
    const thumbnail = await renderImage(
      drawable.source,
      drawable.width,
      drawable.height,
      THUMBNAIL_MAX_EDGE,
      0.78,
    );
    return {
      id: createId(),
      type,
      blob: full.blob,
      thumbnailBlob: thumbnail.blob,
      mimeType: 'image/jpeg',
      width: full.width,
      height: full.height,
      createdAt: new Date().toISOString(),
    };
  } finally {
    drawable.close?.();
  }
}
