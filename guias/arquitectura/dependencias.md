# Dependencias entre módulos

Grafo obtenido de los `import` relativos de los archivos `.ts` (sin specs) de `src/app/`.
El número entre paréntesis es la cantidad de sentencias `import` de un área hacia otra.
Abreviaturas: `shared/ui` = `src/app/shared/components/ui`; `shared/documento-liquidacion-sheet` = `src/app/shared/components/documento-liquidacion-sheet`.

## Grafo entre features

```mermaid
flowchart LR
  NM[nomina-mensual]
  EMP[empleados]
  HD[haberes-descuentos]
  MV[movimientos-variables]
  PG[parametros-generales]
  LIQ[liquidaciones-oficiales]
  PRE[previred]
  LRE[lre]
  RS[remuneraciones-salidas]
  DEC[declaraciones]
  LM[licencias-medicas]
  EMPR[empresas]
  RES[resumen]

  NM -- 24 --> HD
  NM --> EMP
  NM --> PG
  NM --> MV
  LIQ -- 25 --> NM
  LIQ --> PRE
  PRE -- 10 --> NM
  PRE --> LIQ
  PRE --> RS
  LRE --> NM
  LRE --> RS
  LRE --> LIQ
  RS --> NM
  DEC --> PRE
  DEC --> LRE
  DEC --> RS
  DEC --> NM
  DEC --> LIQ
  DEC --> EMPR
  DEC --> HD
  DEC --> EMP
  RES --> RS
  MV --> HD
  MV --> EMP
  HD --> EMP
  LM --> NM
  LM --> EMP
  EMPR --> EMP
  RES --> NM
  RES --> EMP
  RES --> LM
```

## Tabla completa

| Área | Depende de |
|------|-----------|
| `features/nomina-mensual` | shared/ui (67), core (65), haberes-descuentos (24), parametros-generales (15), empleados (10), layout (6), movimientos-variables (5), documento-liquidacion-sheet (3), liquidaciones-oficiales (3), lre (1), empresas (1) |
| `features/liquidaciones-oficiales` | nomina-mensual (25), shared/ui (12), core (9), documento-liquidacion-sheet (4), parametros-generales (2), empleados (2), previred (2), remuneraciones-salidas (1), layout (1) |
| `features/previred` | nomina-mensual (10), shared/ui (8), core (8), liquidaciones-oficiales (5), remuneraciones-salidas (3), layout (1) |
| `features/lre` | core (8), nomina-mensual (6), shared/ui (5), remuneraciones-salidas (3), liquidaciones-oficiales (2), layout (1) |
| `features/remuneraciones-salidas` | nomina-mensual (5), shared/ui (2), liquidaciones-oficiales (1), core (1) |
| `features/resumen` | nomina-mensual (7), empleados (3), licencias-medicas (3), core (2), layout (2), parametros-generales (2), shared/ui (2) |
| `features/licencias-medicas` | shared/ui (5), core (5), empleados (2), layout (2), nomina-mensual (2) |
| `features/movimientos-variables` | core (6), shared/ui (5), haberes-descuentos (5), empleados (4) |
| `features/haberes-descuentos` | shared/ui (13), core (7), empleados (3), layout (1) |
| `features/empresas` | shared/ui (6), core (6), layout (4), empleados (4) |
| `features/empleados` | shared/ui (28), core (11), layout (1) |
| `features/parametros-generales` | shared/ui (20), core (6), layout (2), nomina-mensual (1) |
| `features/administracion` | core (13), shared/ui (5), layout (2), documento-liquidacion-sheet (1) |
| `features/asistente-preguntor` | shared/ui (2), core (1), layout (1) |
| `shared/documento-liquidacion-sheet` | empleados (3), nomina-mensual (3), liquidaciones-oficiales (1), parametros-generales (1), administracion (1) |
| `shared/ui` | core (1) |
| `layout` | core (9), config (1) |
| `core` | config (2) |

## Lectura

- **Base del dominio:** `empleados` no depende de ningún otro feature; casi todos dependen de él.
- **Núcleo de nómina:** `nomina-mensual` es el centro del grafo. Previred, LRE, liquidaciones, licencias y resumen leen sus modelos y servicios.
- **`parametros-generales`** y **`haberes-descuentos`** son proveedores de catálogo para la nómina.

## Observaciones

| # | Observación | Impacto |
|---|------------|---------|
| D-1 | Resuelta. Dentro de `nomina-mensual`, `generador/` usa el resto del módulo (80 imports) y nada fuera de `generador/` lo importa, salvo su ruta, la vista previa de liquidación (Liquidaciones y `detalle-liquidacion.page`) y el presenter de diferencias entre versiones (Liquidaciones). | Mantener ese sentido: lo que necesiten ambos va en `models/`, `rules/`, `data-access/` o `services/` de `nomina-mensual`. |
| D-2 | Ciclos `previred` ⇄ `liquidaciones-oficiales` y `nomina-mensual` ⇄ `parametros-generales` / `lre` / `liquidaciones-oficiales` (1-2 imports en el sentido inverso). | Acoplamientos puntuales; candidatos a mover a un área común. |
| D-3 | `shared/documento-liquidacion-sheet` importa de 5 features. | No es un componente "shared" puro: depende del dominio. |
| D-4 | `app.config.ts` importa íconos de `features/nomina-mensual` (`ADMIN_NOMINAS_LUCIDE_ICONS`). | El registro global de íconos depende de un feature. |

Para regenerar la tabla, recorrer `src/app` y agrupar los `import` relativos por carpeta de primer nivel (y por feature dentro de `features/`).
