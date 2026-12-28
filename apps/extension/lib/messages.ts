import type { AnchorWhy } from './anchor';
import type { SitePage } from './linkedPages';
import type { Series } from './linkedSeries';
import type { ClickKind, PxRect, RelRect, TypedKind, Viewport } from './geometry';
import type { Detection } from './scan';
import type { HtmlCapture } from './htmlCapture';
import type { PageBox } from './fullpage';
import type { PiiType } from './pii';
import type { FrameMode } from './frame';
import type { RawTarget } from './targets';

/** Clic capturé par le content script et envoyé au service worker. */
export interface ClickPayload {
  type: 'fd:click';
  /** Identifiant du clic, annoncé au service dès l'appui (voir `missed`) : la capture qui suit le reprend. */
  intent?: string;
  click: { x: number; y: number };
  element: PxRect | null;
  label: string;
  /** Lot 15 (P4) : genre de l'élément cliqué, pour la bulle d'un clic sans nom. */
  kind?: ClickKind;
  selector: string;
  tag: string;
  viewport: Viewport;
  dpr: number;
  url: string;
  title: string;
  /**
   * Données personnelles possibles et zones imposées (mot de passe, carte, data-fd-blur), trouvées
   * dans la page. Restent dans le navigateur jusqu'à l'écran de vérification.
   */
  detections: Detection[];
  /** L25-01 : taille du document et défilement au moment du clic (capture pleine page). */
  page?: PageBox;
  /** L25-01 : repérages sur tout le document (pixels CSS du document), pour la capture pleine page. */
  pageDetections?: { type: PiiType; rect: PxRect }[];
  /** EXT-02 §5 : cadre demandé dans la barre pour cette capture (zone relative à la fenêtre). */
  frame?: { mode: FrameMode; zone: PxRect | null };
  /** AGENT-01 : éléments interactifs visibles au clic (filtrés à l'envoi : flous, données personnelles). */
  targets?: RawTarget[];
  /** 0.4.30 : la cible du clic était cachée (couverte, invisible) : la bulle sera à placer (lib/anchor.ts). */
  anchorWhy?: AnchorWhy;
}

/** F7 : type de capture choisi dans la popup. */
export type CaptureMode = 'clicks' | 'video' | 'mobile' | 'html';

export type PopupRequest =
  /** P0 : page d'autorisation, accès accordé (relancer la capture) ou refusé (continuer sans). */
  | { type: 'fd:media-ready' }
  /** Continuer sans le périphérique refusé ou absent (l'autre reste). */
  /** `refused` (0.4.25) : Chrome a refusé le micro ; la vidéo part sans voix, le réglage « Micro » ne change pas. */
  | { type: 'fd:media-skip'; mic?: boolean; webcam?: boolean; refused?: boolean }
  /** P0 : « Débloquer » du popup : rouvre la page d'autorisation (état bloqué) de la capture attendue. */
  | { type: 'fd:media-unblock' }
  /** r078 : Chrome a accordé l'accès ; le service démarre la capture attendue (une seule fois). */
  | { type: 'fd:start-pending' }
  | {
      type: 'fd:start';
      workspaceId: string;
      title: string;
      tabId: number;
      mode?: CaptureMode;
      /** Vidéo : identifiant du flux de l'onglet (tabCapture, obtenu dans la popup). */
      streamId?: string;
      mic?: boolean;
      /** 0.4.25 : micro voulu mais refusé ou bloqué par Chrome : vidéo sans voix, dite telle quelle. */
      micRefused?: boolean;
      /** VIDEO-ZOOM-01 §2 : son de l'onglet (activé par défaut). */
      tabAudio?: boolean;
      webcam?: boolean;
      /** EXT-02 §4.2 : masquer les données dans la page pendant l'enregistrement (définitif). */
      liveMask?: boolean;
      /** Format mobile : taille émulée. */
      viewport?: { w: number; h: number };
      /** L25-01 : taille de l'onglet le temps de la capture (null : taille actuelle). */
      size?: { w: number; h: number } | null;
      /** L25-01 : suivre les onglets ouverts depuis l'onglet capturé. */
      followTabs?: boolean;
      /** L26-04 : capture guidée d'une démo créée depuis un modèle (étapes « À capturer »). */
      fill?: FillTarget | null;
      /** L64 §2 : dossier de la nouvelle démo, ou démo existante où ajouter les étapes à la fin. */
      folderId?: string | null;
      appendDemo?: { id: string; title: string } | null;
      /** L64 §3 : rédaction automatique de chaque étape (captures d'écran). */
      autoDraft?: boolean;
      /** Banc seulement (build WXT_E2E=1) : temps et budget du débit adaptatif divisés d'autant. */
      rateScale?: number;
      /** Banc seulement : image du faux flux accéléré (bruit incompressible, ou contenu animé réaliste à 30 i/s). */
      fakeContent?: 'noise' | 'motion';
      /** e2e seulement (build WXT_E2E=1) : effacement des morceaux gardés d'une vidéo retardé d'autant (ms). */
      slowClear?: number;
      /** Banc seulement (build WXT_E2E=1) : écart entre images clés ; 0 = choix de l'encodeur (mesure « avant »). */
      keyframeMs?: number;
      /** e2e seulement (build WXT_E2E=1) : barre refusée par Chrome, ou posée mais qui ne répond jamais. */
      fakeBar?: 'refused' | 'silent';
    }
  | { type: 'fd:stop' }
  | {
      type: 'fd:pause';
      /** Geste clavier (Alt + Maj + P) : dédoublonné avec le raccourci de Chrome. */ key?: boolean;
    }
  | { type: 'fd:cancel' }
  // Capture gardée et pas encore envoyée (lib/unsent.ts) : état, reprise de l'envoi, suppression
  | { type: 'fd:unsent' }
  | { type: 'fd:unsent-resume' }
  | { type: 'fd:unsent-discard' }
  | { type: 'fd:status' };

/**
 * L26-04 : capture guidée. Chaque clic remplit l'étape « À capturer » suivante de la démo (dans l'ordre) ;
 * au-delà, les captures s'ajoutent à la fin.
 */
export interface FillTarget {
  demoId: string;
  title: string;
  steps: Array<{ id: string; title: string }>;
}

/** L25-01 : onglet suivi pendant la capture (numéro d'ordre et titre). */
export interface TrackedTab {
  id: number;
  n: number;
  title: string;
}

/** F7 : messages de la barre d'enregistrement (content script) vers le service worker. */
export type VideoBarRequest =
  | { type: 'fd:video-pause' }
  | {
      type: 'fd:video-mark';
      label: string;
      manual: boolean;
      zones?: Array<{ x: number; y: number; w: number; h: number }>;
    }
  | { type: 'fd:video-stop' }
  /** L60 §2 : bouton Micro de la barre. */
  | { type: 'fd:video-mic' }
  /** VIDEO-ZOOM-01 §2 : bouton « Son de l'onglet » de la barre. */
  | { type: 'fd:video-tab-audio' }
  /** L60 §2 : fin du compte à rebours, l'enregistrement commence. */
  | { type: 'fd:video-go' }
  /** P0 : lien « Autoriser » de la barre (micro ou webcam non autorisé) : ouvre la page d'autorisation. */
  | { type: 'fd:video-allow' }
  | { type: 'fd:video-blurs'; count: number }
  /** EXT-02 §4 : données repérées (extrait masqué, origine) et leurs positions relevées dans la page. */
  | {
      type: 'fd:video-track';
      live: boolean;
      metas: Array<{ id: string; type: string; excerpt: string; by: string; label?: string }>;
      samples: Array<{
        id: string;
        at: number;
        rects: Array<{ x: number; y: number; w: number; h: number }>;
      }>;
    };

/** A8 : barre de la capture HTML (content script) vers le service worker. */
export type HtmlBarRequest =
  /** status : code HTTP de la page chargée (pages liées : une page introuvable n'est pas capturée). */
  | { type: 'fd:html-ready'; status?: number }
  /** Pages liées, variante B : résumé, lancement, arrêt et reprises de la capture en série. */
  | { type: 'fd:linked-info' }
  | { type: 'fd:linked-start'; checked: SitePage[]; unchecked: SitePage[] }
  | { type: 'fd:linked-stop' }
  | { type: 'fd:linked-resume' }
  | { type: 'fd:linked-retry' }
  | { type: 'fd:linked-next' }
  | { type: 'fd:html-page'; capture: HtmlCapture }
  /** transient : l'élément cliqué n'était pas visible dans la dernière page copiée (entrée d'un menu). */
  | {
      type: 'fd:html-click';
      sel: string;
      label: string;
      /** Adresse de la page où le clic est fait : il ne se rattache qu'à la copie de cette page-là. */
      url?: string;
      /** Lot 15 (P4) : genre de l'élément cliqué, pour la bulle d'un clic sans nom. */
      kind?: ClickKind;
      transient?: boolean;
      /** r080 : texte tapé dans le champ (étape de saisie) ; '' : valeur à ne pas montrer. Absent : un clic. */
      typed?: string;
      /** r080 : genre de la saisie (valeur cachée, recherche sans nom). */
      typedKind?: TypedKind;
      /** Lot B : place de l'élément cliqué (fractions de la fenêtre), position de secours de la bulle. */
      rect?: RelRect;
      /** 0.4.30 : la cible était cachée sur l'écran copié : la bulle sera à placer (lib/anchor.ts). */
      anchorWhy?: AnchorWhy;
    }
  | { type: 'fd:html-stop' }
  /** r081 : capture de la fenêtre de l'onglet (PNG), pour l'image fixe des vidéos de la page. */
  | { type: 'fd:html-shot' }
  | { type: 'fd:fetch-asset'; url: string; kind: 'image' | 'font' | 'css' | 'js' | 'data' };

export interface RecordingStatus {
  recording: boolean;
  paused: boolean;
  /** Démo créée à l'envoi (après vérification) ; null pendant la capture. */
  demoId: string | null;
  /** Identifiant de la démo que cette capture créera, fixé au démarrage (null : démo existante visée). */
  newDemoId?: string | null;
  workspaceId: string | null;
  /** Titre saisi au démarrage, utilisé à la création de la démo. */
  title: string;
  tabId: number | null;
  steps: number;
  lastError: string | null;
  /**
   * Clic annoncé dès l'appui et dont la capture n'est pas (encore) arrivée. Si la page change avant la
   * capture, il reste : la barre de la page suivante dit que l'étape n'a pas été capturée (jamais en silence).
   */
  missed?: {
    id: string;
    at: number;
    url?: string;
    /** Image d'une autre taille que la page. */ resized?: boolean;
  } | null;
  /** Capture guidée : la carte « Toutes les étapes sont capturées » a été montrée (une seule fois). */
  guideDoneSeen?: boolean;
  /** EXT-02 §8 : capture lancée depuis l'éditeur, à ajouter à cette démo après l'étape choisie. */
  addTo?: { demoId: string; title: string; after: { n: number; title: string } | null } | null;
  /** F7 : type de capture en cours (absent : captures à chaque clic). */
  mode?: CaptureMode;
  /** F7 : démo mobile (taille émulée), null sinon. */
  viewport?: { w: number; h: number } | null;
  /** F7 : chronomètre de la vidéo (pauses exclues). */
  startedAt?: number;
  pausedAt?: number | null;
  pausedMs?: number;
  micDenied?: boolean;
  /** P0 : webcam demandée mais refusée ou absente (alerte dans la barre). */
  camDenied?: boolean;
  /** P0 : la capture attend l'autorisation du micro ou de la caméra (page de l'extension ouverte). */
  accessAsked?: boolean;
  /** L60 §2 : micro demandé et obtenu (bouton Micro de la barre), coupé ou non. */
  micOn?: boolean;
  micMuted?: boolean;
  /** VIDEO-ZOOM-01 §2 : son de l'onglet demandé (bouton de la barre), coupé ou non. */
  tabAudioOn?: boolean;
  tabAudioMuted?: boolean;
  /** L60 §2 : compte à rebours de 3 s en cours (enregistrement en pause). */
  countdown?: boolean;
  blurredZones?: number;
  /** EXT-02 §4.2 : « Masquer en direct » choisi au démarrage. */
  liveMask?: boolean;
  /** A8 : capture HTML à faire au prochain chargement de page (après un clic qui navigue). */
  htmlAwait?: boolean;
  /** Pages liées, variante B : capture en série en cours ou terminée (null : aucune). */
  series?: Series | null;
  /** L25-01 : taille de l'onglet imposée pendant la capture (null : taille actuelle). */
  size?: { w: number; h: number } | null;
  followTabs?: boolean;
  /** L25-01 : onglets suivis (le premier est l'onglet de départ). */
  tabs?: TrackedTab[];
  /** L25-01 : onglets où le protocole DevTools est attaché (taille, capture pleine page). */
  debugged?: number[];
  /** Option B : taille de fenêtre à rétablir à la fin (taille d'onglet obtenue par windows.update). */
  restoreWindow?: { id: number; width: number; height: number; state: string } | null;
  /** L26-04 : capture guidée (démo à compléter). */
  fill?: FillTarget | null;
  /** L64 §2 : destination choisie dans le popup. */
  folderId?: string | null;
  appendDemo?: { id: string; title: string } | null;
  autoDraft?: boolean;
}
