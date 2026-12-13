import { createContext, useContext } from 'react';

/**
 * PUB-02 §2 : un seul point d'entrée pour publier. La page qui accueille le bouton de publication (éditeur large,
 * vue étroite) fournit `requestPublish()` ; Partager et l'agent l'appellent au lieu de chercher le bouton dans la
 * page. null : la page ne peut pas publier sur place (Partager propose alors un lien vers `?publier=1`).
 */
export const PublishRequestContext = createContext<(() => void) | null>(null);

export const usePublishRequest = () => useContext(PublishRequestContext);
