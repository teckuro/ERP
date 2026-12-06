// CALC-SRV-01: empaqueta src/servidor/calcular-nomina.servidor.ts (Angular + supabase-js + motor)
// en un solo módulo ESM para la Edge Function calcular-nomina. El archivo generado no va a git.
//
//   npm run fn:calcular-nomina:build
//   npm run fn:calcular-nomina:deploy   (build + supabase functions deploy; requiere Supabase CLI y supabase link)
import { build } from 'esbuild';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';

const salida = resolve('supabase/functions/calcular-nomina/motor.bundle.mjs');

await build({
  entryPoints: [resolve('src/servidor/calcular-nomina.servidor.ts')],
  outfile: salida,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  mainFields: ['module', 'main'],
  conditions: ['import'],
  tsconfig: resolve('tsconfig.app.json'),
  minify: true,
  legalComments: 'none',
  // Modo producción de Angular; los decorators se compilan en JIT con @angular/compiler.
  define: { ngDevMode: 'false', ngI18nClosureMode: 'false' },
  banner: { js: '// Generado por scripts/build-fn-calcular-nomina.mjs. No editar.' },
  logLevel: 'warning',
});

const kb = Math.round(statSync(salida).size / 1024);
console.log(`supabase/functions/calcular-nomina/motor.bundle.mjs generado (${kb} KB).`);
