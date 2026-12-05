# calcular-nomina (Edge Function)

CALC-SRV-01: cálculo de la nómina en el servidor, con **el mismo código** que usa la app.

`src/servidor/calcular-nomina.servidor.ts` monta los servicios de Angular (`NominaPeriodoCalculoAdapterService` y lo que este usa) con un cliente Supabase autenticado como el usuario que llama. `scripts/build-fn-calcular-nomina.mjs` lo empaqueta con esbuild en `motor.bundle.mjs` (no versionado), que importa `index.ts`.

## Fases

| Fase | Qué hace | Estado |
|------|----------|--------|
| 1. Comparar | Tras guardar un cálculo en pantalla, la app pide `{ nominaPeriodoId, modo: 'comparar' }`. La función recalcula, compara por trabajador (estado, haberes, descuentos, líquido, bases, AFP, salud, AFC, impuesto) y deja `calcular-nomina: DIFERENCIA` en sus logs si no coincide. No guarda nada. | Este PR |
| 2. Guardar | La función calcula y guarda el snapshot; la app deja de mandar montos. | Pendiente |
| 3. Cerrar | `guardar_nomina_calculo_snapshot` deja de aceptar llamadas de `authenticated`. | Pendiente |

## Desplegar y activar (staging)

1. `supabase link --project-ref <id de erp-staging>` (una vez).
2. `npm run fn:calcular-nomina:deploy`. Genera el bundle y despliega con `verify_jwt = true`.
3. En Vercel (Preview) o en `.env.staging`: `ERP_CALCULO_SERVIDOR=comparar`, y regenerar `app-config.json`.
4. Calcular una nómina en el preview y revisar la consola del navegador (`[calculo-servidor]`) o los logs de la función en el Dashboard.

Como las otras funciones, rechaza `localhost` si `ERP_ALLOWED_ORIGIN` está definido: se prueba en el preview de Vercel.

## Notas

- Lee con la RLS del usuario: solo ve su empresa. Al armar la entrada vuelve a congelar los insumos de la dotación (`congelar_insumos_nomina`), igual que el cálculo en pantalla.
- Límite: 10 cálculos por minuto por usuario (en memoria del isolate).
- Los logs no incluyen RUT ni nombres: solo ids de persona y montos.
