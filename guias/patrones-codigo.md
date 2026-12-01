# Patrones de código

Reglas para escribir código nuevo en `src/app/`. Las capas están descritas en [Capas y arranque](arquitectura/capas.md); el acceso a datos, en [Consultas a Supabase](consultas-supabase.md). Aquí está **dónde va cada cosa y con qué forma**.

## Dónde va cada cosa

| Estoy escribiendo… | Va en | Sufijo |
|--------------------|-------|--------|
| Una consulta o RPC | `data-access/` | `.repository.ts` |
| Conversión fila ↔ modelo | `mappers/` | `.mapper.ts` |
| Una condición de negocio, cálculo o validación | `rules/` | `.rules.ts` |
| Texto, etiqueta o forma para mostrar | `presenters/` | `.presenter.ts` |
| Columnas y filtros de grilla | `utils/` | `-grid.config.ts` |
| Coordinar varios repositorios | `services/` | `.service.ts` |
| Estado compartido entre varias vistas del módulo | `facade/` | `.facade.ts`, `.orquestador.ts` |
| Estado y eventos de una pantalla | `containers/<x>-container/` | `-container.ts` |
| Algo que solo recibe y emite | `components/` | `.component.ts` |
| Un tipo del dominio | `models/` | `.model.ts` |
| Algo sin dominio que usan dos módulos o más | `shared/` | — |
| Sesión, permisos, período, empresa activa | `core/` | — |

## Reglas

| Código | Regla |
|--------|-------|
| C-1 | Las dependencias van en un sentido: container → service → repository. `rules`, `models` y `presenters` no inyectan nada. |
| C-2 | Solo los repositorios de un feature usan `injectSupabase()`. Excepción histórica: `proceso-mensual.service.ts`. |
| C-3 | La lógica de negocio es una función pura en `rules/`, con spec. Ni en el template, ni en el container, ni en el repository. |
| C-4 | Una regla que nace de la ley cita la norma en su comentario (artículo, decreto) y el requisito si existe (`REQ-021`). |
| C-5 | Standalone, `ChangeDetectionStrategy.OnPush`, `inject()`, `input()` / `output()`, `@if` / `@for` con `track`. Sin `@Input`, `*ngIf` ni inyección por constructor en código nuevo. |
| C-6 | Estado con `signal()`, derivado con `computed()`. `effect()` solo para efectos externos (header, foco, preferencia). Sin `BehaviorSubject`: el repo no tiene ninguno. |
| C-7 | No llamar métodos que calculan desde el template; usar `computed()`. |
| C-8 | Nombres del dominio en español y `camelCase` (`cargarEmpleados`). Sufijos técnicos en inglés (`Container`, `Service`). Archivos en kebab-case. |
| C-9 | Los estados de la base se tipan como unión de literales y se traducen a texto en un presenter. |
| C-10 | Sin `any`. Las filas se tipan con `Tables<'x'>`; un error capturado es `unknown`. |
| C-11 | Un feature no importa componentes ni containers de otro: usa sus `services`, `models` o `rules`. No crear ciclos nuevos (los actuales: [Dependencias](arquitectura/dependencias.md)). |
| C-12 | `shared/` y `core/` no importan de `features/`. Excepción histórica: `shared/components/documento-liquidacion-sheet`. |
| C-13 | Archivo nuevo de hasta unas 400 líneas. Al pasarse, se separa por responsabilidad: rules, presenter, componente hijo, facade. |
| C-14 | El permiso se valida en tres niveles: guard de ruta, UI (`*erpPuedeEscribir`) y RLS. Solo RLS es seguridad. |
| C-15 | Formularios reactivos tipados (`NonNullableFormBuilder` o `FormGroup<…>`). Validadores propios como funciones `ValidatorFn`, apoyados en `rules/`. |
| C-16 | Un observable se convierte con `toSignal()` o se corta con `takeUntilDestroyed()`. Sin `subscribe()` suelto. |
| C-17 | Rutas nuevas con `loadComponent` o `loadChildren`; lo pesado y secundario (vista previa, gráfico), con `@defer` y sus bloques de carga y error. |
| C-18 | `@for` con `track` por identificador, no por índice, salvo listas fijas. |
| C-19 | Una carga que se repite (filtro, período) descarta la respuesta vieja: guarda un número de solicitud y solo aplica la última. |

## Container

Referencia corta: `features/empresas/containers/listado-empresas-container/listado-empresas-container.ts`.

```ts
export class ListadoEmpresasContainer implements OnInit {
  private readonly empresasService = inject(EmpresasService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filas = signal<EmpresaListadoFila[]>([]);
  readonly cargando = signal(false);
  readonly mensajeError = signal<string | null>(null);

  readonly subtitulo = computed(() => subtituloListado(this.filas().length));

  constructor() {
    bindShellPageContext(this.destroyRef, () => this.contextoShell());
  }

  ngOnInit(): void {
    void this.cargar();
  }
}
```

La terna `datos / cargando / mensajeError` y el `try / catch / finally` están en [Consultas a Supabase](consultas-supabase.md#4-container-estado-con-signals).

## Escritura

1. Validar con una regla pura. Si bloquea, explicar el motivo: no mostrar una confirmación que va a fallar.
2. Confirmar si es irreversible (`app-message-box`, `decision`).
3. `if (guardando()) return;`, luego `guardando.set(true)`, llamar al service y apagarlo en `finally`.
4. Éxito: recargar desde la base; no «arreglar» la fila a mano.
5. Error: mensaje traducido, conservando lo que el usuario escribió.

La validación de la UI es comodidad. Si la regla protege datos, también existe en la base (constraint, RPC o RLS).

## Regla de negocio

```ts
/**
 * Qué decide, con qué criterio y qué norma o requisito lo respalda.
 */
export function periodosQueBloquean(nominas: readonly NominaDePersona[]): string[] { … }
```

- Recibe datos y devuelve datos: sin fechas implícitas (`new Date()` llega como parámetro), sin red y sin signals.
- Entradas `readonly`; no modifica lo que recibe.
- Devuelve **por qué**, no solo `boolean`, cuando la UI tiene que explicarlo.
- El spec cubre cada estado posible y el caso vacío.

## Pruebas

| Capa | Qué se prueba |
|------|---------------|
| `rules`, `mappers`, `presenters` | Siempre: cada rama |
| `repository` | Parámetros enviados y traducción de errores |
| `container` | Estados cargando, error y vacío; permisos |
| `component` | Solo si tiene lógica de interacción |

Los specs que inyectan permisos usan `provideErpPermisosStub()` (`core/auth/testing/erp-permisos.stub.ts`).

## Antes de cerrar

- [ ] Cada pieza en su carpeta, sin ciclos nuevos (C-1, C-11).
- [ ] Regla de negocio pura y con spec (C-3).
- [ ] `npm run typecheck` y los specs del módulo.
- [ ] Si hay UI: [checklist de diseño](diseno/reglas.md#antes-de-cerrar-un-cambio-visual).
