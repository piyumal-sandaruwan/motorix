import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { apiBase } from '../../api/client';
import { imageUrl } from '../../data/imageUrl';

export function CatalogImage({
  src,
  alt,
  loading,
}: {
  src?: string | null;
  alt: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState<string>();
  if (!src || failed === src)
    return (
      <span className="missing-photo" role="img" aria-label="Image unavailable">
        <ImageOff size={28} />
      </span>
    );
  const url = src.startsWith('/catalog-images/')
    ? apiBase + src
    : imageUrl(src);
  return (
    <img src={url} alt={alt} loading={loading} onError={() => setFailed(src)} />
  );
}
