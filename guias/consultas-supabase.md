# Consultas a Supabase

Cómo leer y escribir datos de Supabase en un módulo de `src/app/features/`.
Ejemplo de referencia: el módulo `empleados` (listado de empleados).

## Las tres capas

```
container  ──▶  service  ──▶  repository  ──▶  Supabase
(signals, UI)   (API del módulo)  (única capa que usa el cliente)
```

| Capa | Archivo de ejemplo | Responsabilidad |
|------|--------------------|-----------------|
| Repository | `features/empleados/data-access/empleados.repository.ts` | Arma la consulta, revisa `error`, mapea filas a modelos del dominio. |
| Service | `features/empleados/services/empleados.service.ts` | Punto de entrada del módulo para los containers. Delega o combina repositorios. |
| Container | `features/empleados/containers/listado-empleados-container/listado-empleados-container.ts` | Llama al service, guarda el resultado en signals y traduce errores para el usuario. |

**Regla:** solo los repositorios llaman a `injectSupabase()`. Un container o componente nunca usa el cliente directamente.

## 1. Repository: escribir la consulta

```ts
@Injectable({ providedIn: 'root' })
export class EmpleadosRepository {
  private readonly supabase = injectSupabase();

  async listar(): Promise<EmpleadoListado[]> {
    const { data, error } = await this.supabase
      .from('vw_persona_factores')
      .select('id_persona,id_contrato,rut,dv,nombres,apellido_paterno,estado')
      .order('id_persona', { ascending: false });

    if (error) {
      throw buildRepositoryError('No fue posible cargar el listado de empleados.', error.message);
    }

    return (data ?? []).map(mapPersonaFactorToEmpleado);
  }
}
```

Puntos clave:

- **Columnas explícitas en `select`**, nunca `'*'`. Así el tipo que infiere `database.types.ts` es exacto y no se traen columnas de más.
- **Supabase no lanza excepciones:** devuelve `{ data, error }`. Siempre revisa `error` y lánzalo como `Error` para que el container lo capture en su `catch`.
- **`data ?? []`**: `data` puede venir `null` aunque no haya error.
- **Un registro:** usa `.maybeSingle()` y devuelve `null` si no existe. `.single()` falla cuando no hay filas.
- **Tipos de fila:** `type PersonaRow = Tables<'persona'>` desde `core/models/database.types.ts`. Si cambias el esquema, regenera ese archivo.
- **Mapear en el repository:** las filas (`snake_case`) se convierten a modelos del dominio con funciones de `mappers/`. El resto del módulo no conoce los nombres de columnas.
- **Consultas independientes en paralelo:** `await Promise.all([...])` en vez de varios `await` seguidos.

### Errores de escritura

Para `insert`/`update`, usa los helpers de `utils/empleados-repository-errors.ts`:

- `isUniqueConstraintError(error, 'nombre_constraint')` → código `23505` (duplicado).
- `buildForeignKeyError(error, { constraint: 'mensaje' }, fallback)` → código `23503` (referencia inválida).

Lanza errores con clase propia (`EmpleadoRutDuplicadoError`) cuando el container necesite reaccionar distinto a ese caso.

## 2. ¿`.from()` o `.rpc()`?

| Situación | Usar |
|-----------|------|
| Leer una tabla o vista, con filtros simples | `.from()` |
| Leer combinando tablas de forma fija | `.from()` sobre una vista (`vw_*`) |
| Leer paginado, con totales o agregados | `.rpc()` (`listar_*`, `resumen_*`) |
| Escribir una sola tabla | `.from()` con RLS |
| Escribir varias tablas que deben quedar **todas o ninguna** | `.rpc()` |
| Cambiar de estado un proceso (aprobar, cerrar, emitir, reabrir) | `.rpc()` |
| Dejar auditoría obligatoria de la acción | `.rpc()` |

**Regla:** si quedar a medias deja datos inválidos, es una RPC. Cada llamada de `.from()` es una petición HTTP y una transacción aparte: si la segunda falla, la primera ya quedó guardada.

Ejemplo de RPC:

```ts
const { data, error } = await this.supabase.rpc('fn_obtener_perfil_laboral_persona', {
  p_id_persona: idPersona,
  p_periodo: periodoYm,
});
```

## 3. Service: la API del módulo

```ts
@Injectable({ providedIn: 'root' })
export class EmpleadosService {
  private readonly empleadosRepository = inject(EmpleadosRepository);

  listar(): Promise<EmpleadoListado[]> {
    return this.empleadosRepository.listar();
  }
}
```

Si el método solo delega, se deja así. La lógica que combina varios repositorios o reglas de negocio va aquí, no en el container.

## 4. Container: estado con signals

```ts
readonly empleados = signal<EmpleadoListado[]>([]);
readonly cargando = signal(false);
readonly mensajeError = signal<string | null>(null);

async cargarEmpleados(): Promise<void> {
  this.cargando.set(true);
  this.mensajeError.set(null);

  try {
    this.empleados.set(await this.empleadosService.listar());
  } catch (err) {
    this.mensajeError.set(mensajeErrorSupabaseParaUsuario(err, 'cargar el listado de empleados'));
  } finally {
    this.cargando.set(false);
  }
}
```

- `cargando.set(false)` va en **`finally`**, para que el spinner se apague también si hay error.
- `mensajeErrorSupabaseParaUsuario` (`core/errors/erp-supabase-user-message.ts`) traduce errores técnicos (RLS, sesión expirada, red, tablas faltantes) a un texto para RRHH. El segundo argumento completa la frase "No se pudo …".
- No muestres `err.message` crudo en pantalla.
- Si una pestaña o un filtro vuelve a consultar la base al cambiar, usa `LecturaEnTurno` (`core/services/lectura-en-turno.ts`) en los `providers` de la pantalla: lee de a una y deja en espera solo la última. Descartar la respuesta atrasada no basta, porque la base igual hace todo el trabajo y corta las consultas por tiempo.

## 5. Seguridad

- La empresa y el rol vienen del JWT (`app_metadata`) y la base filtra con **RLS**. No agregues `.eq('id_empresa', …)` como medida de seguridad: el filtro real lo hace la base.
- Un usuario `consulta` que intenta escribir recibe un error `42501`; `mensajeErrorSupabaseParaUsuario` ya lo traduce. En la UI, oculta el botón con `*erpPuedeEscribir="'<modulo>'"`.

## 6. Tests

En el spec del **service**, reemplaza el repository por un objeto con `vi.fn()`:

```ts
TestBed.configureTestingModule({
  providers: [
    { provide: SUPABASE_CLIENT, useValue: {} },
    { provide: EmpleadosRepository, useValue: { listar: vi.fn().mockResolvedValue([]) } },
  ],
});
```

En el spec del **container**, reemplaza el service, y si el componente usa permisos agrega `provideErpPermisosStub()`.

Correr solo el módulo:

```
npx ng test --watch=false --include='**/empleados/**/*.spec.ts'
```

## Checklist

- [ ] La consulta está en un repository, con columnas explícitas.
- [ ] Se revisa `error` y se lanza un `Error` con mensaje en español.
- [ ] Las filas se mapean a un modelo del dominio.
- [ ] El container usa `try / catch / finally` y `mensajeErrorSupabaseParaUsuario`.
- [ ] Si hay cambio de esquema: migración en `supabase/migrations/` y `database.types.ts` regenerado.
