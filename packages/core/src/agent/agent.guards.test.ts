/**
 * Gardes de CI de l'assistant agent (docs/tech/assistant-agent.md §6). Le registre est la seule source : ces tests
 * empêchent d'y faire entrer un outil interdit, mal classé ou qui naviguerait.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGENT_TOOLS,
  BULK_LIMIT,
  classOf,
  declaredTools,
  MAX_PATH_STEPS,
  UI_PATHS,
  ZONES,
  zoneById,
  type JsonSchema,
} from './index';

const fields = (s: JsonSchema, out: string[] = []): string[] => {
  for (const [k, v] of Object.entries(s.properties ?? {})) {
    out.push(k);
    fields(v, out);
    if (v.items) fields(v.items, out);
  }
  return out;
};

describe('gardes de l’assistant agent', () => {
  it('1 et 12. Aucun outil de classe X (membres, facturation, export, suppression de démo, invitation…)', () => {
    const forbidden =
      /member|role|billing|invoice|integration|api_?key|console|export|invite|contact|delete_(demo|folder|workspace)|read_password|token|secret|remove_blur|publish_comment|add_comment|(^|_)comment(?!s_summary)/;
    expect(AGENT_TOOLS.map((t) => t.name).filter((n) => forbidden.test(n))).toEqual([]);
  });

  it('2. Une C reste C ; toute suppression est C', () => {
    for (const t of AGENT_TOOLS) {
      if (/^delete_/.test(t.name)) expect(t.base, t.name).toBe('C');
      if (t.base === 'C') expect(classOf(t, {}, 0), t.name).toBe('C');
    }
  });

  it('3. Seuil des 25 : chaque M qui prend une liste devient C à 26 éléments', () => {
    for (const t of AGENT_TOOLS.filter((x) => x.base === 'M' && x.countField)) {
      const input = { [t.countField!]: Array.from({ length: BULK_LIMIT + 1 }, (_, i) => i) };
      expect(classOf(t, input), t.name).toBe('C');
    }
  });

  it('4. Aucun champ d’URL à lire, aucune valeur de mot de passe, aucun demo_id ou workspace_id (13)', () => {
    for (const t of AGENT_TOOLS) {
      const f = fields(t.schema);
      expect(
        f.filter((x) => /^(url|href|src|fetch|password|secret|token|demo_ids?|workspace_id)$/i.test(x)),
        t.name,
      ).toEqual([]);
    }
    expect(fields(AGENT_TOOLS.find((t) => t.name === 'set_password')!.schema)).toEqual([]);
  });

  it('4 bis. Schémas stricts : objets fermés, champs requis présents', () => {
    const check = (s: JsonSchema, where: string) => {
      if (s.type === 'object') {
        expect(s.additionalProperties, where).toBe(false);
        for (const r of s.required ?? []) expect(Object.keys(s.properties ?? {}), where).toContain(r);
        for (const [k, v] of Object.entries(s.properties ?? {})) check(v, `${where}.${k}`);
      }
      if (s.items) check(s.items, `${where}[]`);
      if (s.type === 'string')
        expect(s.maxLength ?? (s.enum ? 1 : 0), `${where} : longueur plafonnée`).toBeGreaterThan(0);
      if (s.type === 'array') expect(s.maxItems, `${where} : liste plafonnée`).toBeGreaterThan(0);
    };
    for (const t of AGENT_TOOLS) check(t.schema, t.name);
  });

  it('5. Noms en snake_case, uniques, liste déclarée triée', () => {
    const names = AGENT_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z]+(_[a-z]+)*$/);
    const d = declaredTools({ role: 'owner', mode: 'apply' }).map((t) => t.name);
    expect(d).toEqual([...d].sort((a, b) => a.localeCompare(b)));
  });

  it('6. Chemins d’interface : 5 étapes au plus, chacun utilisé', () => {
    for (const [id, steps] of Object.entries(UI_PATHS)) {
      expect(steps.length, id).toBeGreaterThan(0);
      expect(steps.length, id).toBeLessThanOrEqual(MAX_PATH_STEPS);
    }
  });

  it('9. Capacités « plus tard » : un chemin du registre, jamais déclarées', () => {
    const declared = new Set(declaredTools({ role: 'owner', mode: 'apply' }).map((t) => t.name));
    for (const t of AGENT_TOOLS.filter((x) => x.status === 'later')) {
      expect(t.path && UI_PATHS[t.path], `${t.name} : chemin`).toBeTruthy();
      expect(declared.has(t.name), t.name).toBe(false);
    }
  });

  it('9 bis. Chaque X ou « explique seulement » de la matrice nomme un chemin du registre', () => {
    for (const z of ZONES) for (const p of z.never) expect(UI_PATHS[p], `${z.id} : ${p}`).toBeTruthy();
  });

  it('10. Lecture seule et Lecteur : seulement des L', () => {
    for (const input of [
      { role: 'owner' as const, mode: 'read' as const },
      { role: 'viewer' as const, mode: 'apply' as const },
    ])
      for (const t of declaredTools(input)) expect(t.base, t.name).toBe('L');
  });

  it('11. Zones : chaque outil a une zone de la matrice (ou est un L du dialogue) ; aucune M ni C dans une zone L ou none', () => {
    for (const t of AGENT_TOOLS) {
      if (t.zone === null) {
        expect(t.base, t.name).toBe('L');
        continue;
      }
      const z = zoneById(t.zone);
      expect(z, t.name).toBeTruthy();
      if (z.level === 'L' || z.level === 'none') expect(t.base, `${t.name} dans ${z.id}`).toBe('L');
      if (z.level === 'M' && t.base === 'C')
        expect(z.namedC, `${t.name} : C nommée de ${z.id}`).toContain(t.name);
    }
  });

  it('14. Aucun outil qui navigue (open_*, go_*, navigate*, show_*, focus_*)', () => {
    expect(
      AGENT_TOOLS.map((t) => t.name).filter((n) => /^(open|go|navigate|show|focus|scroll|select)_?/.test(n)),
    ).toEqual([]);
  });

  it('14 bis. Exécuteurs : ni routeur, ni location, ni history, ni ouverture de panneau, ni focus hors du panneau', () => {
    const dir = resolve(__dirname, '../../../../apps/web/src/components/ai/agent');
    if (!existsSync(dir)) return; // exécuteurs livrés au lot A1
    const bad =
      /react-router|useNavigate|navigate\(|location\.|history\.|setTool\(|openHelp|\.focus\(|scrollIntoView/;
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walk(join(d, e.name))
          : /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)
            ? [join(d, e.name)]
            : [],
      );
    for (const f of walk(dir)) expect(bad.test(readFileSync(f, 'utf8')), f).toBe(false);
  });

  it('15. Grille : chaque outil prêt a sa fiche complète (5 critères)', () => {
    for (const t of AGENT_TOOLS.filter((x) => x.status === 'ready')) {
      const g = t.grid;
      expect(g, t.name).toBeTruthy();
      for (const k of ['value', 'experience', 'security', 'reversibility', 'clarity'] as const)
        expect(g![k]?.length, `${t.name}.${k}`).toBeGreaterThan(10);
    }
  });

  it('Parité : plafonds SQL (agent_zone_max) = plafonds du registre', () => {
    const dir = resolve(__dirname, '../../../../supabase/migrations');
    const file = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .reverse()
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .find((sql) => sql.includes('function public.agent_zone_max'));
    expect(file).toBeTruthy();
    const body = file!.slice(file!.indexOf('function public.agent_zone_max'));
    const sql = Object.fromEntries(
      [...body.matchAll(/when '([a-z_.]+)' then '([a-zA-Z]+)'/g)].map((m) => [m[1], m[2]]),
    );
    expect(sql).toEqual(Object.fromEntries(ZONES.map((z) => [z.id, z.max])));
  });
});
