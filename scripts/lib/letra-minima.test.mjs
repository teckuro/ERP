import assert from 'node:assert/strict';
import { test } from 'node:test';

import { letrasChicas } from '../check-letra-minima.mjs';

test('encuentra letras de menos de 12 px, en px, rem, token y clase', () => {
  const css = [
    'font-size: 11px;',
    'font-size: 0.75rem;',
    'font-size: var(--erp-text-xs, 0.665rem);',
    '--erp-text-sm: 0.72rem;',
    '<p class="text-[0.68rem]">',
  ].join('\n');
  assert.deepEqual(
    letrasChicas(css).map(({ linea }) => linea),
    [1, 2, 3, 4, 5],
  );
});

test('acepta 12 px o más, y el 0 que esconde el texto', () => {
  assert.deepEqual(letrasChicas('font-size: 12px;\nfont-size: 0.8rem;\nfont-size: 0;'), []);
});
