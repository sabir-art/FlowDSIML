/**
 * AGENT-01 C1 · Fenêtre de confirmation d'une action C (spec agent-01-confirmations.md §1, maquette confirmations.html) :
 * MODAL-01, tuile de l'action, titre en question, ce qui part, si c'est réversible, bouton nommé par l'action. Le focus
 * s'ouvre sur « Annuler » ; Annuler, Échap et la croix valent un refus. Aucune action C ne part sans ce clic.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AudioLines,
  Braces,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  Layers,
  Link,
  Link2Off,
  Lock,
  Rocket,
  Timer,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { formatDate } from '../lib/format';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { ConfirmSpec, LinkSpot } from './agentEdits';
import { demoPathCount, demoLeadsCount, quizAttemptsCount } from './api';
import { audioLeft, useAiStatus } from '../lib/ai';
import { voiceTime } from './agentVoice';

/**
 * AGENT-01 §1 bis : adresse d'origine inconnue (maquette lien-inconnu.html). Adresse en entier, non cliquable, domaine
 * en gras sous sa forme réelle (xn--) ; « Copier l’adresse » ; origine dans la démo quand l'agent l'y a lue.
 */
function UnknownLink({ spot, inText }: { spot: LinkSpot; inText?: boolean }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const url = spot.url;
  let shown = url;
  let parts: [string, string, string] = [url, '', ''];
  try {
    const u = new URL(url);
    shown = u.href;
    const head = `${u.protocol}//`;
    parts = [head, u.host, shown.slice(head.length + u.host.length)];
  } catch {
    // Adresse illisible : montrée telle quelle, sans domaine en gras
  }
  // Nom international : forme réelle rappelée sous l'adresse
  const intl = /[^ -~]/.test(url);
  const where = spot.origin
    ? `${t('editor.stepN', { n: spot.origin.n })} · ${t(
        spot.origin.part === 'bubble'
          ? 'agent.confirm.unknown_link.inBubble'
          : 'agent.confirm.unknown_link.inStep',
      )}`
    : '';
  return (
    <>
      <p>{t('agent.confirm.unknown_link.body')}</p>
      {/* Lien dans un texte : le texte cliquable peut cacher une autre adresse, on montre les deux */}
      {inText && spot.label && (
        <p className="ai-ag-muted ai-cf-src">
          {spot.where
            ? t('agent.confirm.unknown_link.linkText', {
                label: spot.label,
                where: `${t('editor.stepN', { n: spot.where.n })} · ${t(`agent.confirm.unknown_link.part.${spot.where.part}`)}`,
              })
            : t('agent.confirm.unknown_link.linkTextBare', { label: spot.label })}
        </p>
      )}
      {where && <p className="ai-ag-muted ai-cf-src">{t('agent.confirm.unknown_link.origin', { where })}</p>}
      <div className="ai-cf-url">
        <code>
          {parts[0]}
          <b>{parts[1]}</b>
          {parts[2]}
        </code>
        <button
          type="button"
          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
          aria-label={t('agent.confirm.unknown_link.copy')}
          onClick={() => {
            void navigator.clipboard?.writeText(shown).then(
              () => setCopied(true),
              () => undefined,
            );
          }}
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </button>
        <span className="sr-only" role="status">
          {copied ? t('agent.confirm.unknown_link.copied') : ''}
        </span>
      </div>
      {intl && parts[1] && (
        <p className="ai-ag-muted ai-cf-src">{t('agent.confirm.unknown_link.real', { host: parts[1] })}</p>
      )}
    </>
  );
}

/**
 * §1 bis : une fenêtre par adresse inconnue, l'une après l'autre (lien dans un texte, spec 1f380e52) ; « Annuler »
 * sur l'une annule tout l'appel. Bouton d'action : une seule adresse.
 */
function UnknownLinkDialog({
  spec,
  onConfirm,
  onCancel,
}: {
  spec: ConfirmSpec;
  onConfirm: (label: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const next = useRef(false);
  const spots: LinkSpot[] = spec.links?.length
    ? spec.links
    : [{ url: spec.url ?? '', host: spec.host ?? '', origin: spec.origin }];
  const spot = spots[Math.min(at, spots.length - 1)]!;
  const title = t(spec.inText ? 'agent.confirm.unknown_link.titleText' : 'agent.confirm.unknown_link.title');
  const label = t('agent.confirm.unknown_link.confirm');
  return (
    <ConfirmDialog
      // Nouvelle fenêtre par adresse : le focus revient sur « Annuler »
      key={at}
      open
      className="ai-cf-linkdlg"
      icon={<ExternalLink />}
      title={title}
      confirmLabel={label}
      body={<UnknownLink spot={spot} inText={spec.inText} />}
      onConfirm={() => {
        if (at < spots.length - 1) {
          // ConfirmDialog ferme après la confirmation : cette fermeture-là ouvre l'adresse suivante, ce n'est pas un refus
          next.current = true;
          setAt(at + 1);
        } else onConfirm(label);
      }}
      onClose={() => {
        if (next.current) next.current = false;
        else onCancel();
      }}
    />
  );
}

export function AgentConfirm({
  spec,
  demoId,
  ws,
  onConfirm,
  onCancel,
}: {
  spec: ConfirmSpec;
  demoId: string;
  /** Espace de la démo : temps de voix restant ce mois-ci (C4). */
  ws: string;
  /** Clic sur le bouton de l'action : son libellé exact, rendu au serveur avec l'heure du clic (§3.2). */
  onConfirm: (label: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  // Questions et quiz entier : le nombre de réponses déjà reçues est toujours dit, même 0
  const quiz = spec.kind === 'delete_questions' || spec.kind === 'delete_quiz';
  const [answers, setAnswers] = useState<number | null>(quiz ? null : 0);
  // Formulaire (§1 quinquies) : le nombre de leads déjà reçus est toujours dit, même 0
  const [leads, setLeads] = useState<number | null>(spec.kind === 'delete_form' ? null : 0);
  useEffect(() => {
    if (spec.kind !== 'delete_form') return;
    let live = true;
    void demoLeadsCount(demoId).then(({ count }) => live && setLeads(count ?? 0));
    return () => {
      live = false;
    };
  }, [spec.kind, demoId]);
  // Quiz entier (A3d) : formations dont la démo est un module (leur validation change sans quiz)
  const [paths, setPaths] = useState<number | null>(spec.kind === 'delete_quiz' ? null : 0);
  useEffect(() => {
    if (!quiz) return;
    let live = true;
    void quizAttemptsCount(demoId).then(({ count }) => live && setAnswers(count ?? 0));
    if (spec.kind === 'delete_quiz')
      void demoPathCount(demoId).then(({ count }) => live && setPaths(count ?? 0));
    return () => {
      live = false;
    };
  }, [quiz, spec.kind, demoId]);

  // Voix off (C4) : temps restant ce mois-ci ; s'il ne suffit pas, l'encart passe en danger et le bouton est désactivé
  const voice = spec.kind === 'generate_voice';
  const { status } = useAiStatus(voice ? ws : undefined);
  const left = voice ? audioLeft(status, 'voice') : null;
  const need = spec.seconds ?? 0;
  const short = voice && left != null && left < need;

  const k =
    spec.kind === 'bulk'
      ? `agent.confirm.bulk.${spec.tool === 'set_texts' || spec.tool === 'translate_texts' ? 'texts' : 'items'}`
      : `agent.confirm.${spec.kind}`;
  const one = spec.count === 1;
  const params = {
    count: spec.count,
    n: spec.n ?? 0,
    title: spec.title ?? '',
    mode: spec.mode ? t(`access.mode.${spec.mode}`) : '',
    d: voiceTime(need),
  };
  const title = t(`${k}.${one && spec.kind === 'delete_questions' ? 'titleOne' : 'title'}`, params);
  const label = t(`${k}.${one && spec.kind === 'delete_questions' ? 'confirmOne' : 'confirm'}`, params);
  // Publier, dépublier (C2) : tuile fusée, bouton principal (pas danger), sans liste
  const publishing = spec.kind === 'publish_demo' || spec.kind === 'unpublish_demo';
  // Accès (C3) : tuile cadenas, bouton principal nommé par le verbe (« Changer l'accès », « Autoriser 2 domaines »)
  const access = spec.kind === 'set_access_mode' || spec.kind === 'set_allowed_domains';
  // Seuil des 25 (C5) : modification en nombre, réversible ; « Modifier 26 textes » pour les textes
  const bulk = spec.kind === 'bulk';
  // Lien de partage (outils reportés §4) : tuile lien, bouton principal « Créer le lien »
  const link = spec.kind === 'create_share_link';
  // Désactiver un lien (§4, arbitrage UX 8ba99050) : tuile lien barré en ton neutre, réversible dans Partager
  const linkOff = spec.kind === 'revoke_share_link';
  // Variable utilisée ailleurs (§1 quater) : tuile accolades, bouton principal « Modifier la variable »
  const wideVar = spec.kind === 'set_variable';
  // « Démo CRM, Accueil des agents, Rapports… et 2 autres » : 3 titres au plus, jamais ceux des démos non visibles
  const shown = (spec.demos ?? []).slice(0, 3).join(', ');
  const more = Math.max(0, (spec.demos ?? []).length - 3);
  const titles = more ? `${shown}${t(`${k}.more`, { count: more })}` : shown;
  const seen = (spec.demos ?? []).length;
  const hiddenText = spec.hidden ? t(`${k}.hidden`, { count: spec.hidden }) : '';
  const where = seen
    ? hiddenText
      ? t(`${k}.withHidden`, { where: t(`${k}.where`, { count: seen, titles }), hidden: hiddenText })
      : t(`${k}.where`, { count: seen, titles })
    : hiddenText;
  const which = spec.link
    ? spec.link.name
      ? t(`${k}.whichNamed`, { name: spec.link.name, tail: spec.link.tail })
      : t(`${k}.which`, { date: formatDate(spec.link.at).replace(/ /g, '\u00a0'), tail: spec.link.tail })
    : '';
  if (spec.kind === 'unknown_link')
    return <UnknownLinkDialog spec={spec} onConfirm={onConfirm} onCancel={onCancel} />;
  return (
    <ConfirmDialog
      open
      danger={!publishing && !access && !bulk && !voice && !link && !linkOff && !wideVar}
      icon={
        publishing ? (
          <Rocket />
        ) : access ? (
          <Lock />
        ) : bulk ? (
          <Layers />
        ) : voice ? (
          <AudioLines />
        ) : link ? (
          <Link />
        ) : linkOff ? (
          <Link2Off />
        ) : wideVar ? (
          <Braces />
        ) : (
          <Trash2 />
        )
      }
      title={title}
      confirmLabel={label}
      confirmDisabled={short || (voice && !status)}
      body={
        voice ? (
          <>
            <p>{t(`${k}.body`, params)}</p>
            {!!spec.replaced && <p>{t(`${k}.replaced`, { count: spec.replaced })}</p>}
            <div className={`ai-cf-cost${short ? ' is-short' : ''}`}>
              {short ? <CircleAlert aria-hidden="true" /> : <Timer aria-hidden="true" />}
              <span>
                {short ? (
                  <>
                    <b>{t(`${k}.short`, { d: voiceTime(need), left: voiceTime(left ?? 0) })}</b>
                    <br />
                    {t(`${k}.owner`)}
                  </>
                ) : (
                  <>
                    <b>{t(`${k}.cost`, { d: voiceTime(need) })}</b>
                    {left != null && (
                      <>
                        <br />
                        <span className="ai-ag-muted">{t(`${k}.left`, { d: voiceTime(left) })}</span>
                      </>
                    )}
                  </>
                )}
              </span>
            </div>
          </>
        ) : (
          <>
            {!publishing &&
              !bulk &&
              !link &&
              !linkOff &&
              spec.kind !== 'set_access_mode' &&
              spec.kind !== 'delete_chapter' &&
              spec.kind !== 'delete_quiz' &&
              spec.kind !== 'delete_cta' &&
              spec.kind !== 'delete_image_layer' &&
              spec.kind !== 'delete_form' &&
              spec.kind !== 'set_variable' &&
              spec.kind !== 'delete_variable' &&
              ((spec.kind !== 'delete_questions' && spec.kind !== 'delete_voice') || !one) && (
                <ul className="ai-cf-list">
                  {spec.items.map((x, i) => (
                    <li key={i}>
                      {t(`${k}.item${x.text ? '' : 'Bare'}`, { n: x.n, b: x.b ?? 0, text: x.text })}
                    </li>
                  ))}
                </ul>
              )}
            {spec.kind === 'delete_questions' ? (
              answers === null ? null : (
                <>
                  <p>{t(`${k}.body`, { count: answers })}</p>
                  {/* AGENT-03 §3 : rétablissables 30 jours depuis l'Historique */}
                  <p>{t(`${k}.undo`, { count: spec.count })}</p>
                </>
              )
            ) : spec.kind === 'delete_quiz' ? (
              // A3d : questions, participations et attestations gardées, « Annuler », puis l'effet sur les formations
              answers === null || paths === null ? null : (
                <>
                  <p>{t(`${k}.questions`, { count: spec.count })}</p>
                  <p>{t(`${k}.body`, { count: answers })}</p>
                  <p>{t(`${k}.undo`)}</p>
                  {paths > 0 && (
                    <div className="fd-alert fd-alert--warning">
                      <TriangleAlert aria-hidden="true" />
                      <p>{t(`${k}.paths`, { count: paths })}</p>
                    </div>
                  )}
                </>
              )
            ) : spec.kind === 'delete_cta' ? (
              // §1 quinquies : le libellé, le domaine seulement (jamais l'adresse complète), puis « Annuler »
              <>
                <p>
                  {t(spec.domain ? `${k}.body` : `${k}.bodyNext`, {
                    label: spec.title ?? '',
                    domain: spec.domain ?? '',
                  })}
                </p>
                <p>{t(`${k}.undo`)}</p>
              </>
            ) : spec.kind === 'set_variable' ? (
              // §1 quater : autres démos lisibles (et non visibles, sans titre), lignes avant → après, « Annuler »
              <>
                <p>{t(`${k}.body`, { where })}</p>
                <ul className="ai-cf-list">
                  {(spec.lines ?? []).map((l) => (
                    <li key={l.field}>{t(`${k}.line.${l.field}`, { before: l.before, after: l.after })}</li>
                  ))}
                </ul>
                <p>{t(`${k}.undo`)}</p>
              </>
            ) : spec.kind === 'delete_variable' ? (
              // §1 quater, fenêtre réduite : variable utilisée nulle part (utilisée : refus VAR_USED)
              <>
                <p>{t(`${k}.body`)}</p>
                <p>{t(`${k}.undo`)}</p>
              </>
            ) : spec.kind === 'delete_form' ? (
              // §1 quinquies : champs supprimés, leads gardés (toujours dits, même 0), puis « Annuler »
              leads === null ? null : (
                <>
                  <p>{t(spec.count === 1 ? `${k}.fieldsOne` : `${k}.fields`, { count: spec.count })}</p>
                  <p>{leads === 0 ? t(`${k}.leadsNone`) : t(`${k}.leads`, { count: leads })}</p>
                  <p>{t(`${k}.undo`)}</p>
                </>
              )
            ) : spec.kind === 'delete_image_layer' ? (
              // §1 quinquies : retirée de l'étape seulement (la capture ne change pas), puis « Annuler »
              <>
                <p>{t(`${k}.body`)}</p>
                <p>{t(`${k}.undo`)}</p>
              </>
            ) : spec.kind === 'delete_voice' ? (
              // A3d : script gardé, suppression douce (« Annuler » pendant 30 jours), secondes du mois non rendues
              <>
                <p>{t(`${k}.body`)}</p>
                <p>{t(`${k}.undo`)}</p>
                <p className="ai-ag-muted">{t(`${k}.quota`)}</p>
              </>
            ) : (
              <p>
                {t(spec.kind === 'set_access_mode' ? `${k}.body.${spec.mode}` : `${k}.body`, {
                  ...params,
                  which,
                })}
              </p>
            )}
          </>
        )
      }
      onConfirm={() => onConfirm(label)}
      onClose={onCancel}
    />
  );
}
