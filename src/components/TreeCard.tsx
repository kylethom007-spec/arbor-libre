import { Link } from 'react-router-dom';
import { CONDITION_LABELS, type Tree } from '../types';
import { PhotoView } from './PhotoView';

export function treeTitle(tree: Tree): string {
  return tree.label || tree.commonName || `Tree ${tree.displayNumber}`;
}

export function TreeCard({ tree, distanceMeters }: { tree: Tree; distanceMeters?: number }) {
  const distance = distanceMeters === undefined
    ? undefined
    : distanceMeters < 1_000
      ? `${Math.round(distanceMeters)} m away`
      : `${(distanceMeters / 1_000).toFixed(1)} km away`;

  return (
    <Link className="tree-card" to={`/tree/${tree.id}`}>
      <PhotoView photoId={tree.primaryPhotoId} alt="" className="tree-card__photo" />
      <span className="tree-card__body">
        <span className="eyebrow">Tree {tree.displayNumber}</span>
        <strong>{treeTitle(tree)}</strong>
        <span className="tree-card__meta">
          <span className={`status-dot status-dot--${tree.condition}`} />
          {CONDITION_LABELS[tree.condition]}
          {distance ? ` · ${distance}` : ''}
        </span>
      </span>
      <span className="tree-card__arrow" aria-hidden="true">›</span>
    </Link>
  );
}
