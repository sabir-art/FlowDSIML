import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findRadiusIssues, isControl, radii } from './check-radius.mjs';

const rules = (css) => findRadiusIssues(css).map((i) => i.regle);

test('valeur en dur refusée (règle 1)', () => {
  assert.deepEqual(rules('.a { border-radius: 8px; }'), [1]);
  assert.deepEqual(rules('.a { border-radius: 0.5rem; }'), [1]);
  assert.deepEqual(rules('.a { border-top-left-radius: 3px; }'), [1]);
  assert.deepEqual(rules('.a { border-radius: 16px 16px 0 0; }'), [1]);
  assert.deepEqual(rules('.a { border-radius: var(--fd-radius-md, 8px) 4px; }'), [1]);
  assert.deepEqual(rules('@media (max-width: 600px) { .a { border-radius: 12px; } }'), [1]);
});

test('jetons, 0, 50 % et calc() dérivé d’un jeton permis', () => {
  assert.deepEqual(rules('.a { border-radius: var(--fd-radius-surface); }'), []);
  assert.deepEqual(rules('.a { border-radius: var(--fd-radius-overlay) var(--fd-radius-overlay) 0 0; }'), []);
  assert.deepEqual(rules('.a { border-radius: 0; }'), []);
  assert.deepEqual(rules('.avatar { border-radius: 50%; }'), []);
  assert.deepEqual(rules('.a { border-radius: calc(var(--fd-radius-surface) - 1px) 0; }'), []);
  assert.deepEqual(rules('/* border-radius: 8px; */ .a { color: red; }'), []);
});

test('contrôle hors rayon de contrôle refusé (règle 2)', () => {
  assert.deepEqual(rules('.fd-btn { border-radius: var(--fd-radius-round); }'), [2]);
  assert.deepEqual(rules('.mk .bar > .btn:hover { border-radius: var(--fd-radius-surface); }'), [2]);
  assert.deepEqual(rules('.rmp-btn { border-radius: var(--fd-radius-tag); }'), [2]);
  assert.deepEqual(rules('.segmented button { border-radius: var(--fd-radius-control-sm); }'), []);
  assert.deepEqual(rules('.fd-input, .x { border-radius: var(--fd-radius-control); }'), []);
});

test('repérage des contrôles et des sélecteurs', () => {
  assert.equal(isControl('.toolbar .fd-btn:focus-visible'), true);
  assert.equal(isControl('.fd-btn .icon'), false);
  assert.equal(isControl('.btn-group'), false);
  assert.equal(isControl('.card, .x > .input'), true);
  const [r] = radii('.a,\n.b {\n  border-radius: 4px;\n}');
  assert.deepEqual(r, { selector: '.a, .b', value: '4px', line: 3 });
});
