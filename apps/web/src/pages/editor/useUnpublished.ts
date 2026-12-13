import { useEffect, useState } from 'react';
import { versionPublishedAt } from './api';

/**
 * Modifications non publiées : démo jamais publiée, ou modifiée après la mise en ligne de sa version
 * (2 s de marge pour l'enregistrement qui suit la publication). Éditeur large et vue étroite (PUB-02 §1).
 */
export function useUnpublished(
  demo: { status: string; updated_at: string; current_version_id: string | null } | null | undefined,
): boolean {
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const versionId = demo?.current_version_id;
  useEffect(() => {
    if (!versionId) return setPublishedAt(null);
    void versionPublishedAt(versionId).then(({ data }) => setPublishedAt(data?.published_at ?? null));
  }, [versionId]);
  if (!demo) return false;
  return (
    demo.status !== 'published' ||
    (publishedAt !== null && Date.parse(demo.updated_at) > Date.parse(publishedAt) + 2000)
  );
}
