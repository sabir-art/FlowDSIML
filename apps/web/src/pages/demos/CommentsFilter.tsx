import { useTranslation } from 'react-i18next';
import { MessageSquare } from 'lucide-react';
import { Menu, endCheck } from '../../components/Menu';
import { FilterMenu } from '../../components/toolbar/ListToolbar';
import { useNarrow } from '../../lib/useNarrow';

/**
 * RE-02 : filtre « Avec commentaires ouverts » de la page Démos. Bouton à icône dans la barre, qui reste ainsi sur une
 * ligne colonne Dossiers ouverte ; avec son texte dans la feuille « Filtres » sous 768 px.
 */
export function CommentsFilter({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useTranslation();
  const sheet = useNarrow(768);
  const label = t('demos.comments.filter');
  const value = (x: boolean) => t(x ? 'demos.comments.withOpen' : 'demos.comments.all');
  const items = [false, true].map((x) => ({
    label: value(x),
    radio: true,
    current: on === x,
    end: endCheck(on === x),
    onSelect: () => onChange(x),
  }));
  if (sheet)
    return <FilterMenu icon={<MessageSquare />} label={label} value={value(on)} active={on} items={items} />;
  return (
    <span className={`demos-comf${on ? ' is-on' : ''}`}>
      <Menu
        icon={<MessageSquare size={16} aria-hidden="true" />}
        tip
        align="start"
        label={`${label}\u00a0: ${value(on)}`}
        items={items}
      />
    </span>
  );
}
