import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { Tables } from '@flowdsiml/supabase-types';
import { Button } from '@flowdsiml/ui';
import { supabase } from '../../lib/supabase';
import { check } from '../../lib/useAction';
import { useToast } from '../../components/Toast';

type Path = Tables<'paths'>;

/** L13-07 : champ « Nom de la nouvelle formation » de la fenêtre « Formations et structures ». */
export function PathNewForm({
  wsId,
  run,
  onCreated,
}: {
  wsId: string;
  run: (fn: () => Promise<void>) => Promise<unknown>;
  onCreated: (p: Path) => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [newTitle, setNewTitle] = useState('');
  return (
    <form
      className="gm-new"
      onSubmit={(e) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        void run(async () => {
          const p = check(
            await supabase
              .from('paths')
              .insert({ workspace_id: wsId, title: newTitle.trim() })
              .select()
              .single(),
          );
          setNewTitle('');
          await onCreated(p);
          toast(t('learners.paths.created', { title: p.title }));
        });
      }}
    >
      <input
        className="fd-input"
        placeholder={t('learners.paths.newTitle')}
        aria-label={t('learners.paths.newTitle')}
        maxLength={160}
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
      />
      <Button
        type="submit"
        icon={<Plus />}
        aria-label={t('learners.paths.create')}
        disabled={!newTitle.trim()}
      />
    </form>
  );
}
