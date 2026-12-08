/**
 * Le serveur lit une copie générée du registre : elle doit rester celle du code (docs/tech/assistant-agent.md §1.3).
 * Régénérer : UPDATE_AGENT_TOOLS=1 pnpm vitest run src/agent/serverExport.test.ts (dans packages/core).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SERVER_COPY, agentToolsJson } from './serverExport';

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
