import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (mode = 'link'): EditSnapshot =>
  ({ steps: [], hotspots: [], access: { mode, domains: [] } }) as unknown as EditSnapshot;

describe('accès à la démo (C3)', () => {
  it('mode d’accès : lien ou domaine ; « mot de passe » ouvre la fenêtre du mot de passe', () => {
    const r = planEdit('set_access_mode', { mode: 'domain' }, snap());
    expect(r.ok && [r.edit.action, r.edit.access, r.edit.confirm?.mode]).toEqual([
      'access',
      { mode: 'domain' },
      'domain',
    ]);
    expect(planEdit('set_access_mode', { mode: 'link' }, snap())).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(planEdit('set_access_mode', { mode: 'invite' }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
    const pw = planEdit('set_access_mode', { mode: 'password' }, snap());
    expect(pw.ok && [pw.edit.tool, pw.edit.action, pw.edit.confirm?.kind]).toEqual([
      'set_password',
      'password',
      'set_password',
    ]);
  });

  it('mot de passe : aucune valeur dans l’action ; « changer » quand la démo en a déjà un', () => {
    const r = planEdit('set_password', { password: 'ne-doit-pas-servir' }, snap());
    expect(r.ok && JSON.stringify(r.edit)).not.toContain('ne-doit-pas-servir');
    expect(r.ok && r.edit.confirm?.n).toBeUndefined();
    const c = planEdit('set_password', {}, snap('password'));
    expect(c.ok && c.edit.confirm?.n).toBe(1);
  });

  it('domaines : normalisés, distincts, refusés s’ils ne sont pas des domaines', () => {
    const r = planEdit(
      'set_allowed_domains',
      { domains: ['@Acme.example', 'globex.example', 'acme.example'] },
      snap(),
    );
    expect(r.ok && r.edit.access).toEqual({ domains: ['acme.example', 'globex.example'] });
    expect(r.ok && r.edit.count).toBe(2);
    expect(planEdit('set_allowed_domains', { domains: ['https://x.example'] }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(planEdit('set_allowed_domains', { domains: [] }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });
});
