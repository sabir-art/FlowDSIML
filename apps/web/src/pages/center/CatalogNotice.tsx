import './center-catalogue.css';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import { useToast } from '../../components/Toast';
import { errorMessage } from '../../lib/errors';
import { dismissCatalogNotice } from './api';

/**
 * r119 (cas « centre de formation publié ») : les réglages de l'ancienne page publique sont gardés dans le
 * type « Catalogue de démos ». L'encart le dit une fois ; « Compris » le ferme pour de bon.
 */
export function CatalogNotice({ ws, onDone }: { ws: string; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const ok = async () => {
    const { error } = await dismissCatalogNotice(ws);
    if (error) return toast(errorMessage(t, error), undefined, { tone: 'warning' });
    onDone();
  };
  return (
    <div className="cat-notice" role="status">
      <Info size={16} aria-hidden="true" />
      <span>{t('catalog.notice')}</span>
      <Button onClick={() => void ok()}>{t('catalog.noticeOk')}</Button>
    </div>
  );
}
