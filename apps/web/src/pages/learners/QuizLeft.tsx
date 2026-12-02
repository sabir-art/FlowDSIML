import { useTranslation } from 'react-i18next';
import { type QuizIssue } from './progress';

export function QuizLeft({ issue, onGrant }: { issue: QuizIssue; onGrant: () => void }) {
  const { t } = useTranslation();
  if (issue.left === 0)
    return (
      <span className="l13-quizleft">
        {t('learners.quiz.exhausted')}{' '}
        <button type="button" className="l13-link" onClick={onGrant}>
          {t('learners.actions.grant')}
        </button>
      </span>
    );
  if (issue.left === null) return null;
  return <span className="l13-quizleft">{t('learners.quiz.left', { count: issue.left })}</span>;
}
