# Pruebas

Se aplica a todo cambio. Unitarias con **Vitest** a través de `ng test` (`@angular/build:unit-test`); E2E y visuales con **Playwright** contra **staging**.

## Qué se prueba

- **Todo cambio de lógica trae su prueba** en el mismo cambio. Un bug se corrige con una prueba que primero falla y luego pasa.
- Por capa (`guias/patrones-codigo.md` § Pruebas):

| Capa                                | Qué cubrir                                                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `rules/`, `mappers/`, `presenters/` | Cada rama, el caso vacío y los bordes (tope imponible, días del mes, mes de 28/31, montos en 0, UF/UTM del período). |
| `repository`                        | Parámetros enviados a Supabase y traducción de errores.                                                              |
| `service`                           | Repository reemplazado con `vi.fn()` (`guias/consultas-supabase.md` §6).                                             |
| `container`                         | Estados cargando, error, vacío y con datos; permisos.                                                                |
| `component`                         | Solo si tiene lógica de interacción.                                                                                 |

- **Casos de error:** respuesta con `error` de Supabase, red caída, dato nulo o mal formado. El usuario ve un mensaje traducido y no se pierde lo escrito.
- **Permisos:** con `provideErpPermisosStub({ soloConsulta: true })` los botones de escritura no aparecen; los guards se prueban con y sin permiso. Un `42501` de RLS se traduce con `mensajeErrorSupabaseParaUsuario`.
- Un cambio de RLS, RPC o Edge Function se comprueba en staging con el usuario `consulta` (por ejemplo `npm run smoke:sec`), no solo con el admin.
- Reglas que nacen de la ley: el spec cita el caso de la norma (C-4).

## Cómo

- Specs junto al archivo (`x.rules.ts` → `x.rules.spec.ts`). Fechas inyectadas como parámetro, nunca `new Date()` implícito.
- Datos ficticios. Nunca RUT, nombres ni sueldos reales en fixtures o snapshots.
- No usar `.only`, no dejar `.skip` sin motivo escrito, y no debilitar una aserción para que pase.
- Ninguna prueba ni script apunta a **producción**.

## Comandos (de lo más barato a lo más caro)

```
npm run typecheck
npx ng test --watch=false --include='**/<modulo>/**/*.spec.ts'
npm run lint:texto
npx ng test --watch=false
```

E2E (`npm run test:e2e:*`, `test:gate:*`) escriben en staging: correrlos solo al cerrar un bloque y avisando antes. Antes de dar algo por terminado, informar qué se corrió y el resultado real (si algo falló o no se corrió, decirlo).
