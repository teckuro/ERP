# calcular-nomina (Edge Function)

CALC-SRV-01: cálculo de la nómina en el servidor, con **el mismo código** que usa la app.

`src/servidor/calcular-nomina.servidor.ts` monta los servicios de Angular (`NominaPeriodoCalculoAdapterService` y lo que este usa) con un cliente Supabase autenticado como el usuario que llama. `scripts/build-fn-calcular-nomina.mjs` lo empaqueta con esbuild en `motor.bundle.mjs` (no versionado), que importa `index.ts`.

## Fases

| Fase | Qué hace | Estado |
|------|----------|--------|
| 1. Comparar | Tras guardar un cálculo en pantalla, la app pide `{ nominaPeriodoId, modo: 'comparar' }`. La función recalcula, compara por trabajador (estado, haberes, descuentos, líquido, bases, AFP, salud, AFC, impuesto) y registra el resultado en `nomina_calculo_verificacion`. El paso Cálculo muestra «Verificado por el servidor» o un aviso (no bloquea) con cuántos trabajadores difieren. No toca el cálculo guardado. | Este PR |
| 2. Guardar | La función calcula y guarda el snapshot; la app deja de mandar montos. | Pendiente |
| 3. Cerrar | `guardar_nomina_calculo_snapshot` deja de aceptar llamadas de `authenticated`. | Pendiente |

## Desplegar y activar (staging)

1. Migración `20261206120000_calc_srv01_verificacion_calculo.sql`: `npm run db:dev -- supabase/migrations/20261206120000_calc_srv01_verificacion_calculo.sql`.
2. `npm run fn:calcular-nomina:build` y `supabase functions deploy calcular-nomina --project-ref <id de erp-staging>`. Con `--project-ref` explícito: `npm run fn:calcular-nomina:deploy` despliega al proyecto que esté enlazado.
3. En Vercel (Preview) o en `.env.staging`: `ERP_CALCULO_SERVIDOR=comparar`, y regenerar `app-config.json`.
4. Calcular una nómina en el preview y revisar la consola del navegador (`[calculo-servidor]`) o los logs de la función en el Dashboard.

Como las otras funciones, rechaza `localhost` si `ERP_ALLOWED_ORIGIN` está definido: se prueba en el preview de Vercel.

## Notas

- Escribe la verificación con `service_role`: `authenticated` solo puede leerla, así nadie marca su propio cálculo como verificado.
- Lee con la RLS del usuario: solo ve su empresa. No escribe: recalcula con las fichas ya congeladas de la nómina (`nomina_insumo_trabajador`), las mismas del cálculo guardado.
- Límite: 10 cálculos por minuto por usuario (en memoria del isolate).
- Los logs no incluyen RUT ni nombres: solo ids de persona y montos.
