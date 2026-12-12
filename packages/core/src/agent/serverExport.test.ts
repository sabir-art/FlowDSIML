/**
 * Le serveur lit une copie générée du registre : elle doit rester celle du code (docs/tech/assistant-agent.md §1.3).
 * Régénérer : UPDATE_AGENT_TOOLS=1 pnpm vitest run src/agent/serverExport.test.ts (dans packages/core).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINK_TRUST_COPY, SERVER_COPY, agentToolsJson, linkTrustCopy } from './serverExport';

const root = resolve(__dirname, '../../../..');
const path = join(root, SERVER_COPY);
const want = `${JSON.stringify(agentToolsJson(), null, 2)}\n`;

describe('AGENT-01 : copie du registre pour l’Edge Function', () => {
  it('agent-tools.json est à jour (fichier généré, jamais édité à la main)', () => {
    if (process.env.UPDATE_AGENT_TOOLS === '1') writeFileSync(path, want);
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path, 'utf8')).toBe(want);
  });
});

describe('AGENT-01 §1 bis : copie de la provenance des adresses pour l’Edge Function', () => {
  it('linkTrust.ts du serveur est la copie exacte du cœur (fichier généré, jamais édité à la main)', () => {
    const copy = join(root, LINK_TRUST_COPY);
    const wanted = linkTrustCopy(readFileSync(join(__dirname, 'linkTrust.ts'), 'utf8'));
    if (process.env.UPDATE_AGENT_TOOLS === '1') writeFileSync(copy, wanted);
    expect(existsSync(copy)).toBe(true);
    expect(readFileSync(copy, 'utf8')).toBe(wanted);
  });
});
