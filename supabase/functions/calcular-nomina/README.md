# calcular-nomina (Edge Function)

CALC-SRV-01/02/03: cálculo de la nómina en el servidor, con **el mismo código** que usa la app.

`src/servidor/calcular-nomina.servidor.ts` monta los servicios de Angular (`NominaPeriodoCalculoAdapterService` y lo que este usa) con un cliente Supabase autenticado como el usuario que llama. `scripts/build-fn-calcular-nomina.mjs` lo empaqueta con esbuild en `motor.bundle.mjs` (no versionado), que importa `index.ts`.

## Fases

| Fase | Qué hace | Estado |
|------|----------|--------|
| 1. Comparar | Tras guardar un cálculo en pantalla, la app pide `{ nominaPeriodoId, modo: 'comparar' }`. La función recalcula, compara por trabajador (estado, haberes, descuentos, líquido, bases, AFP, salud, AFC, impuesto) y registra el resultado en `nomina_calculo_verificacion`. El paso Cálculo muestra «Verificado por el servidor» o un aviso (no bloquea) con cuántos trabajadores difieren. No toca el cálculo guardado. | En producción |
| 1b. Exigir (CALC-SRV-02) | Migración `20261206150000`: en las empresas con `nomina_politica_calculo.verificacion_servidor_obligatoria`, un trigger impide aprobar (o pasar a liquidada o cerrada) si la última verificación del cálculo vigente no coincide. Un cálculo con verificación queda congelado: nadie modifica sus trabajadores, conceptos ni totales. El paso Cálculo muestra «Verificando en el servidor…» y, si la verificación falla, un botón para verificar de nuevo. | Este PR |
| 2 y 3. Solo el servidor (CALC-SRV-03) | Con `ERP_CALCULO_SERVIDOR=servidor` la app pide `{ nominaPeriodoId, modo: 'calcular' }`: la función corre `NominaPeriodoCalculoAdapterService.calcular` y guarda. El guardado del cálculo y la transición a «calculada» van por `guardar_nomina_calculo_snapshot_servidor` y `transicionar_nomina_periodo_servidor` (solo service_role), que toman la identidad del usuario y bajan a `authenticated`: corren con su RLS y sus permisos. Migración `20261207120000`: en las empresas con `calculo_solo_servidor`, triggers rechazan montos de cálculo, cálculo vigente y totales de nómina que no vengan de esas RPC. | Este PR |

## Desplegar y activar (staging)

1. Migración `20261206120000_calc_srv01_verificacion_calculo.sql`: `npm run db:dev -- supabase/migrations/20261206120000_calc_srv01_verificacion_calculo.sql`.
2. `npm run fn:calcular-nomina:build` y `supabase functions deploy calcular-nomina --project-ref <id de erp-staging>`. Con `--project-ref` explícito: `npm run fn:calcular-nomina:deploy` despliega al proyecto que esté enlazado. Producción: `ERP_CONFIRMO_PROD=si npm run fn:calcular-nomina:deploy:prod`, que toma el proyecto de `.env`.
3. En Vercel (Preview) o en `.env.staging`: `ERP_CALCULO_SERVIDOR=comparar`, y regenerar `app-config.json`.
4. Calcular una nómina en el preview y revisar la consola del navegador (`[calculo-servidor]`) o los logs de la función en el Dashboard.

Como las otras funciones, rechaza `localhost` salvo que el proyecto tenga `ERP_AMBIENTE=dev` (staging).

## Calcular solo en el servidor (CALC-SRV-02 y 03)

Orden, para no dejar a nadie sin poder calcular:

1. Migraciones `20261206150000` y `20261207120000`. Staging: `npm run db:dev -- supabase/migrations/<archivo>` (en ese orden). Producción: `ERP_CONFIRMO_PROD=si npm run apply:calc-srv03-bd`. Solas no cambian nada.
2. `npm run fn:calcular-nomina:build` y `supabase functions deploy calcular-nomina --project-ref <id>`.
3. Vercel (o `.env.staging`): `ERP_CALCULO_SERVIDOR=servidor` y volver a desplegar.
4. Activar por empresa. Producción: `ERP_CONFIRMO_PROD=si ERP_ACTIVAR_EMPRESAS=todas npm run apply:calc-srv03-bd`. Staging: `npm run db:dev -- --sql "INSERT INTO nomina_politica_calculo (id_empresa, verificacion_servidor_obligatoria, calculo_solo_servidor) VALUES (1, TRUE, TRUE) ON CONFLICT (id_empresa) DO UPDATE SET verificacion_servidor_obligatoria = TRUE, calculo_solo_servidor = TRUE, actualizado_at = NOW()"`.

Para volver atrás: `UPDATE nomina_politica_calculo SET calculo_solo_servidor = FALSE, verificacion_servidor_obligatoria = FALSE WHERE id_empresa = <id>` y `ERP_CALCULO_SERVIDOR=comparar`.

## Notas

- Escribe la verificación con `service_role`: `authenticated` solo puede leerla, así nadie marca su propio cálculo como verificado.
- Lee con la RLS del usuario: solo ve su empresa. No escribe: recalcula con las fichas ya congeladas de la nómina (`nomina_insumo_trabajador`), las mismas del cálculo guardado.
- Límite: 10 cálculos por minuto por usuario (en memoria del isolate).
- Los logs no incluyen RUT ni nombres: solo ids de persona y montos.
