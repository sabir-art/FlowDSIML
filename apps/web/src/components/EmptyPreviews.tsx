/**
 * EMPTY-01 §3 : aperçus des états vides « premier usage ». Petites maquettes du résultat rempli, faites
 * des briques de l'app (lignes, étiquettes, pastilles) avec des données fictives fixes. Décoratifs :
 * EmptyState les rend aria-hidden et inertes. Jetons seulement, donc justes en clair et en sombre.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Bell, Copy, Image as ImageIcon, KeyRound, Shapes, Type, Webhook } from 'lucide-react';
import { TagChip } from './Tags';
/** Espace insécable entre un nombre et son unité (règle des espaces du 02/12). */
const NBSP = '\u00a0';

const Row = ({ children }: { children: ReactNode }) => <div className="fd-es-row">{children}</div>;
const Main = ({ a, b }: { a: ReactNode; b?: ReactNode }) => (
  // data-gap-exempt : maquette réduite, lignes de texte serrées comme dans une vraie liste (§18.6)
  <span className="fd-es-main" data-gap-exempt="">
    <span>{a}</span>
    {b && <span className="fd-es-muted">{b}</span>}
  </span>
);

/** Glossaire : ancien terme (gris) → nouveau terme. */
export function GlossaryPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[1, 2, 3].map((n) => (
        <Row key={n}>
          <span className="fd-es-muted">{t(`emptyPreview.gloss${n}a`)}</span>
          <ArrowRight />
          <span>{t(`emptyPreview.gloss${n}b`)}</span>
        </Row>
      ))}
    </>
  );
}

/** Étiquettes : deux démos avec leurs étiquettes de couleur. */
export function TagsPreview() {
  const { t } = useTranslation();
  const sales = <TagChip tag={{ name: t('emptyPreview.tagSales'), color: 'blue' }} />;
  return (
    <>
      <Row>
        <span className="fd-es-thumb" />
        <Main
          a={t('emptyPreview.demo1')}
          b={
            <span className="fd-es-tags" data-gap-exempt="">
              {sales}
              <TagChip tag={{ name: t('emptyPreview.tagTraining'), color: 'green' }} />
            </span>
          }
        />
      </Row>
      <Row>
        <span className="fd-es-thumb" />
        <Main
          a={t('emptyPreview.demo2')}
          b={
            <span className="fd-es-tags" data-gap-exempt="">
              {sales}
            </span>
          }
        />
      </Row>
    </>
  );
}

/** Clés d'accès : nom, clé masquée et date, bouton copier. */
export function KeysPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[1, 2].map((n) => (
        <Row key={n}>
          <KeyRound />
          <Main a={t(`emptyPreview.key${n}`)} b={t(`emptyPreview.key${n}Meta`)} />
          <span className="fd-es-box fd-es-end">
            <Copy />
          </span>
        </Row>
      ))}
    </>
  );
}

/** Webhooks : adresse, événement, état « Actif ». */
export function WebhooksPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        ['https://hooks.example.com/leads', t('emptyPreview.hook1')],
        ['https://intranet.example.com/demos', t('emptyPreview.hook2')],
      ].map(([url, event]) => (
        <Row key={url}>
          <Webhook />
          <Main a={url} b={event} />
          <span className="fd-es-dot fd-es-end">{t('emptyPreview.active')}</span>
        </Row>
      ))}
    </>
  );
}

/** Variables : nom de la variable → valeur. */
export function VariablesPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        [t('emptyPreview.var1'), 'Camille'],
        [t('emptyPreview.var2'), 'Acme CRM'],
      ].map(([name, value]) => (
        <Row key={name}>
          <span className="fd-es-tag fd-es-mono">{`{{${name}}}`}</span>
          <ArrowRight />
          <span>{value}</span>
        </Row>
      ))}
    </>
  );
}

/** Équipe : personnes invitées, leur rôle, « Invité ». */
export function TeamPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        ['Camille Durand', t('roles.editor')],
        ['Sami Leroy', t('roles.viewer')],
      ].map(([name, role]) => (
        <Row key={name}>
          <span className="fd-es-avatar">{name![0]}</span>
          <Main a={name} b={role} />
          <span className="fd-es-tag fd-es-end">{t('members.statusInvited')}</span>
        </Row>
      ))}
    </>
  );
}

/** L27 (c) : journal des téléchargements, deux exports fictifs (SCORM, PDF). */
export function DownloadsPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        ['Camille Durand', 'Onboarding CRM', t('downloads.previewWhen1'), 'SCORM'],
        ['Sami Leroy', 'Créer une opportunité', t('downloads.previewWhen2'), 'PDF'],
      ].map(([name, demo, when, fmt]) => (
        <Row key={name}>
          <span className="fd-es-avatar">{name![0]}</span>
          <Main a={demo} b={`${name} · ${when}`} />
          <span className="fd-es-tag fd-es-end">{fmt}</span>
        </Row>
      ))}
    </>
  );
}

/** Intégrations connectées : deux connexions fictives, « Connecté ». */
export function ConnectionsPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        ['Slack', t('emptyPreview.conn1')],
        ['Webhook', 'https://hooks.example.com/leads'],
      ].map(([name, detail]) => (
        <Row key={name}>
          <span className="fd-es-box">{name === 'Slack' ? '#' : <Webhook />}</span>
          <Main a={name} b={detail} />
          <span className="fd-es-dot fd-es-end">{t('emptyPreview.connected')}</span>
        </Row>
      ))}
    </>
  );
}

/** Démos : deux démos (vignette, titre, nombre d'étapes). */
export function DemosPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        [t('emptyPreview.demo1'), 8],
        [t('emptyPreview.demo2'), 5],
      ].map(([name, n]) => (
        <Row key={name}>
          <span className="fd-es-thumb" />
          <Main a={name} b={t('emptyPreview.steps', { count: n as number })} />
        </Row>
      ))}
    </>
  );
}

/** Dossier vide : une démo posée dans un contour pointillé (dépôt). */
export function FolderPreview() {
  const { t } = useTranslation();
  return (
    <div className="fd-es-drop">
      <Row>
        <span className="fd-es-thumb" />
        <Main a={t('emptyPreview.demo1')} b={t('emptyPreview.steps', { count: 8 })} />
      </Row>
    </div>
  );
}

/** Sandbox : trois pages miniatures reliées par deux traits. */
export function SandboxPreview() {
  return (
    <div className="fd-es-pages">
      <span className="fd-es-page" />
      <span className="fd-es-link" />
      <span className="fd-es-page" />
      <span className="fd-es-link" />
      <span className="fd-es-page" />
    </div>
  );
}

/** Médiathèque : trois vignettes avec leur type (image, vidéo, PDF). */
export function MediaPreview() {
  const { t } = useTranslation();
  return (
    <div className="fd-es-grid">
      {/* r115 : les tuiles suivent les types acceptés à l'import (image, logo, police), rien d'autre */}
      {[
        [<ImageIcon key="i" />, t('emptyPreview.mediaImage')],
        [<Shapes key="l" />, t('emptyPreview.mediaLogo')],
        [<Type key="f" />, t('emptyPreview.mediaFont')],
      ].map(([icon, label], i) => (
        <span key={i} className="fd-es-tile">
          {icon}
          <span className="fd-es-muted">{label}</span>
        </span>
      ))}
    </div>
  );
}

/** Leads : initiales, adresse, démo, date. */
export function LeadsPreview() {
  const { t } = useTranslation();
  return (
    <>
      {[
        ['CD', 'camille@example.com', t('emptyPreview.lead1')],
        ['SL', 'sami@example.com', t('emptyPreview.lead2')],
      ].map(([ini, mail, meta]) => (
        <Row key={mail}>
          <span className="fd-es-avatar">{ini}</span>
          <Main a={mail} b={meta} />
        </Row>
      ))}
    </>
  );
}

/** Analytics et Visiteurs : un mini histogramme et un indicateur. */
export function AnalyticsPreview() {
  const { t } = useTranslation();
  return (
    <div className="fd-es-chart">
      <span className="fd-es-kpi">
        <b>42</b>
        <span className="fd-es-muted">{t('emptyPreview.visits')}</span>
      </span>
      <span className="fd-es-bars">
        <span style={{ height: '45%' }} />
        <span style={{ height: '80%' }} />
        <span style={{ height: '60%' }} />
      </span>
    </div>
  );
}

/** Alertes : une alerte active. */
export function AlertsPreview() {
  const { t } = useTranslation();
  return (
    <Row>
      <Bell />
      <Main a={t('emptyPreview.alert')} b={t('emptyPreview.alertMeta')} />
      <span className="fd-es-switch fd-es-end" />
    </Row>
  );
}

/** Apprenants : nom et progression. */
export function LearnersPreview() {
  return (
    <>
      {[
        ['Camille Durand', 60],
        ['Sami Leroy', 100],
      ].map(([name, pct]) => (
        <Row key={name}>
          <span className="fd-es-avatar">{(name as string)[0]}</span>
          <Main a={name} b={<span className="fd-es-progress" style={{ ['--p' as string]: `${pct}%` }} />} />
          <span className="fd-es-muted fd-es-end">{`${pct}${NBSP}%`}</span>
        </Row>
      ))}
    </>
  );
}

/** Formations et Centre : une formation, ses modules et sa progression. */
export function CenterPreview() {
  const { t } = useTranslation();
  return (
    <Row>
      <span className="fd-es-thumb" />
      <Main
        a={t('emptyPreview.course')}
        b={
          <span className="fd-es-course" data-gap-exempt="">
            {t('emptyPreview.modules', { count: 3 })}
            <span className="fd-es-progress" style={{ ['--p' as string]: '40%' }} />
          </span>
        }
      />
    </Row>
  );
}
