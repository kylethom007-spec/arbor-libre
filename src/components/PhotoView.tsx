import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { useObjectUrl } from '../hooks/useObjectUrl';

interface Props {
  photoId?: string;
  alt: string;
  className?: string;
}

/** Load only the small thumbnail for lists; full images stay out of memory. */
export function PhotoView({ photoId, alt, className }: Props) {
  const photo = useLiveQuery(() => photoId ? db.photos.get(photoId) : undefined, [photoId]);
  const url = useObjectUrl(photo?.thumbnailBlob);
  return url ? (
    <img className={className} src={url} alt={alt} />
  ) : (
    <div className={`${className ?? ''} photo-placeholder`} aria-label="No tree photo">
      <span aria-hidden="true">♧</span>
    </div>
  );
}
