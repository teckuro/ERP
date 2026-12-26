import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { DataGridComponent, type DataGridServerQuery } from '../../../../shared/components/ui/data-grid';
import { EmpleadoListado } from '../../models/empleado-listado.model';
import { PAGINA_VACIA, type PaginaEmpleados } from '../../models/empleado-listado-pagina.model';
import { TablaEmpleadosComponent } from './tabla-empleados';

function fila(over: Partial<EmpleadoListado>): EmpleadoListado {
  return {
    id: 1,
    idContrato: null,
    rut: '1-9',
    nombre: 'Test',
    cargo: 'Cargo',
    departamento: 'CC',
    fechaIngreso: '2020-01-01',
    sueldoBase: 0,
    monedaContrato: null,
    estado: 'borrador',
    estadoFicha: 'BORRADOR',
    aptoParaRemuneraciones: false,
    pasoAltaAvanzada: null,
    ...over,
  };
}

function pagina(filas: EmpleadoListado[], over: Partial<PaginaEmpleados> = {}): PaginaEmpleados {
  const n = filas.length;
  return {
    ...PAGINA_VACIA,
    filas,
    total: n,
    ids: filas.map(({ id }) => id),
    vistas: { activos: n, alta: n, todos: n },
    ...over,
  };
}

describe('TablaEmpleadosComponent', () => {
  const persistenceKey = 'empleados.data-grid.v3';
  let component: TablaEmpleadosComponent;
  let fixture: ComponentFixture<TablaEmpleadosComponent>;

  beforeEach(async () => {
    localStorage.removeItem(persistenceKey);

    await TestBed.configureTestingModule({
      imports: [TablaEmpleadosComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(TablaEmpleadosComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.removeItem(persistenceKey);
  });

  const raiz = () => fixture.nativeElement as HTMLElement;
  const grilla = () =>
    fixture.debugElement.query(By.directive(DataGridComponent))
      .componentInstance as DataGridComponent<EmpleadoListado>;
  const APTA = { estadoFicha: 'VALIDO', aptoParaRemuneraciones: true } as const;
  const separado = (apellidos: string, nombres: string) => ({
    apellidos,
    nombres,
    ordenNombre: `${apellidos}\t${nombres}`,
  });
  async function poner(entradas: Record<string, unknown>): Promise<void> {
    for (const [clave, valor] of Object.entries(entradas)) {
      fixture.componentRef.setInput(clave, valor);
    }
    await fixture.whenStable();
  }
  async function crearEscuchando(
    entradas: Record<string, unknown>,
  ): Promise<DataGridServerQuery[]> {
    fixture.destroy();
    fixture = TestBed.createComponent(TablaEmpleadosComponent);
    component = fixture.componentInstance;
    const consultas: DataGridServerQuery[] = [];
    component.consultaChange.subscribe((consulta) => consultas.push(consulta));
    await poner(entradas);
    return consultas;
  }
  function guardarFiltros(filterValues: Record<string, unknown>): void {
    fixture.destroy();
    localStorage.setItem(
      persistenceKey,
      JSON.stringify({ filterValues, pageSize: 10, sortColumnId: 'nombre', sortDirection: 'asc' }),
    );
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('Continuar alta: ruta nuevo + idPersona y etiqueta cuando hay paso guardado', () => {
    const e = fila({ id: 42, pasoAltaAvanzada: 3 });
    expect(component.primaryActionLink(e)).toEqual(['/empleados', 'nuevo']);
    expect(component.primaryActionQueryParams(e)).toEqual({ idPersona: '42' });
    expect(component.menuPrimaryActionLabel(e)).toBe('Continuar alta');
    expect(component.labelEstadoVisual(e)).toBe('Borrador');
    expect(component.pendingLabel(e)).toBe('Paso 4 de 10');
  });

  it('sin paso avanzado: accion primaria va a ficha del empleado', () => {
    const e = fila({
      id: 7,
      pasoAltaAvanzada: null,
      estado: 'activo',
      estadoFicha: 'VALIDO',
      aptoParaRemuneraciones: true,
    });
    expect(component.primaryActionLink(e)).toEqual(['/empleados', 7]);
    expect(component.primaryActionQueryParams(e)).toEqual({});
    expect(component.menuPrimaryActionLabel(e)).toBe('Ver ficha');
  });

  it('En proceso sin paso avanzado abre la ficha y avisa que faltan datos', () => {
    const e = fila({
      estado: 'en_proceso',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
    });

    expect(component.labelEstadoVisual(e)).toBe('En proceso');
    expect(component.pendingLabel(e)).toBe('Faltan datos');
    expect(component.primaryActionLink(e)).toEqual(['/empleados', 1]);
  });

  it('Apto: estado Activo y ficha Al día', () => {
    const e = fila({
      estado: 'activo',
      estadoFicha: 'VALIDO',
      aptoParaRemuneraciones: true,
      pasoAltaAvanzada: null,
    });

    expect(component.labelEstadoVisual(e)).toBe('Activo');
    expect(component.pendingLabel(e)).toBe('Al día');
    expect(component.fichaPideAccion(e)).toBe(false);
  });

  it('la acción principal es Continuar alta o Ver ficha segun paso avanzado', () => {
    expect(component.menuPrimaryActionLabel(fila({ pasoAltaAvanzada: 2 }))).toBe('Continuar alta');
    expect(component.menuPrimaryActionLabel(fila({ estadoFicha: 'INCOMPLETO' }))).toBe('Ver ficha');
    expect(component.menuPrimaryActionLabel(fila({ estado: 'activo', estadoFicha: 'VALIDO' }))).toBe(
      'Ver ficha',
    );
  });

  it('el nombre abre la ficha (E4)', async () => {
    fixture.componentRef.setInput('pagina', pagina([
      fila({ id: 7, nombre: 'Ana Rojas', estado: 'activo', estadoFicha: 'VALIDO' }),
    ]));
    await fixture.whenStable();

    const enlace = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '[data-testid="abrir-ficha-nombre"]',
    );
    expect(enlace?.textContent?.trim()).toBe('Ana Rojas');
    expect(enlace?.getAttribute('href')).toBe('/empleados/7');
  });

  it('cargo y departamento largos pasan a otra línea para no tapar el sueldo', async () => {
    fixture.componentRef.setInput('pagina', pagina([
      fila({ cargo: 'Asistente administrativa', departamentoEmpresa: 'Administración y finanzas' }),
    ]));
    await fixture.whenStable();
    const textos = [
      ...raiz()
        .querySelector('table .empleado-primera')!
        .closest('td')!
        .querySelectorAll('span'),
    ].map((celda) => celda.textContent?.trim());

    expect(textos).toEqual(['Asistente administrativa', 'Administración y finanzas']);
  });

  it('las acciones son íconos por fila y el perfil de consulta solo puede ver', async () => {
    fixture.componentRef.setInput('pagina', pagina([
      fila({ id: 7, nombre: 'Ana Rojas', estado: 'activo', estadoFicha: 'VALIDO' }),
      fila({ id: 8, nombre: 'Luis Soto', estado: 'inactivo', estadoFicha: 'INCOMPLETO' }),
    ]));
    await fixture.whenStable();
    const raiz = fixture.nativeElement as HTMLElement;
    const tabla = raiz.querySelector('.data-grid-table-view')!;
    const pedidos: number[] = [];
    component.desactivarEmpleado.subscribe((empleado) => pedidos.push(empleado.id));
    component.reactivarEmpleado.subscribe((empleado) => pedidos.push(empleado.id));

    tabla.querySelector<HTMLButtonElement>('[data-testid="desactivar-empleado"]')!.click();
    tabla.querySelector<HTMLButtonElement>('[data-testid="reactivar-empleado"]')!.click();
    expect(pedidos).toEqual([7, 8]);

    fixture.componentRef.setInput('puedeEditar', false);
    await fixture.whenStable();
    expect(tabla.querySelectorAll('[data-testid="ver-ficha"]')).toHaveLength(2);
    expect(tabla.querySelector('[data-testid="desactivar-empleado"]')).toBeNull();
    expect(tabla.querySelector('[data-testid="reactivar-empleado"]')).toBeNull();
  });

  it('las pestañas muestran la cantidad y avisan el cambio de vista', async () => {
    fixture.componentRef.setInput('vistas', [
      { id: 'activos', label: 'Activos', count: 4 },
      { id: 'alta', label: 'En alta', count: 1 },
    ]);
    await fixture.whenStable();
    const elegidas: string[] = [];
    component.vistaChange.subscribe((vista) => elegidas.push(vista));
    const alta = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="vista-alta"]',
    )!;

    expect(alta.textContent?.replace(/\s+/g, ' ').trim()).toBe('En alta 1');
    alta.click();
    expect(elegidas).toEqual(['alta']);
  });

  it('Reactivar solo para Inactivos y Desactivar solo para quien no lo está (E7)', () => {
    const inactivo = fila({ estado: 'inactivo', estadoFicha: 'INCOMPLETO' });
    const activo = fila({ estado: 'activo', estadoFicha: 'VALIDO' });
    const enAlta = fila({ estado: 'en_proceso', pasoAltaAvanzada: 2 });

    expect(component.puedeReactivar(inactivo)).toBe(true);
    expect(component.puedeDesactivar(inactivo)).toBe(false);
    expect(component.puedeReactivar(activo)).toBe(false);
    expect(component.puedeDesactivar(activo)).toBe(true);
    expect(component.puedeDesactivar(enAlta)).toBe(false);

    component.puedeEditar = false;
    expect(component.puedeReactivar(inactivo)).toBe(false);
  });

  it('Activo no apto: el estado sigue siendo Activo y la ficha avisa que faltan datos', () => {
    const e = fila({
      estado: 'activo',
      estadoFicha: 'INCOMPLETO',
      aptoParaRemuneraciones: false,
      pasoAltaAvanzada: null,
    });

    expect(component.labelEstadoVisual(e)).toBe('Activo');
    expect(component.pendingLabel(e)).toBe('Faltan datos');
    expect(component.fichaPideAccion(e)).toBe(true);
  });

  it('la primera consulta ya lleva los filtros y el orden guardados', async () => {
    guardarFiltros({ busqueda: 'Ana' });
    const consultas = await crearEscuchando({ loading: true });

    expect(consultas).toHaveLength(1);
    expect(consultas[0]).toMatchObject({
      page: 1,
      filterValues: { busqueda: 'Ana' },
      orden: { columnId: 'nombre', direction: 'asc' },
    });
  });

  it('un enlace con filtro manda sobre lo que se filtró la última vez', async () => {
    guardarFiltros({ busqueda: 'Ana', situacionFicha: ['aptas'] });
    const consultas = await crearEscuchando({
      filtroSituacionFicha: 'incompletas',
      pagina: pagina([fila({})]),
    });

    expect(consultas.at(-1)!.filterValues).toEqual({ situacionFicha: ['incompletas'] });
    expect(raiz().textContent).toContain('Con pendientes');
  });

  it('muestra las filas en el orden que trae la base, con el apellido primero', async () => {
    await poner({
      pagina: pagina([
        fila({ id: 2, nombre: 'Zoe Ábalos', ...separado('Ábalos', 'Zoe') }),
        fila({ id: 1, nombre: 'Ana Soto', ...separado('Soto', 'Ana') }),
      ]),
    });
    const [primero] = raiz().querySelectorAll('[data-testid="abrir-ficha-nombre"]');
    expect(primero.textContent?.replace(/\s+/g, ' ').trim()).toBe('Ábalos, Zoe');
    expect(primero.querySelector('b')?.textContent).toContain('Ábalos');
  });

  it('cambiar de pestaña empieza por la primera página y suelta la selección', async () => {
    const personas = [fila({ id: 1 }), fila({ id: 2 })];
    await poner({ pagina: pagina(personas, { total: 90 }) });
    grilla().goToPage(3);
    grilla().toggleRowSelection(personas[0], { target: { checked: true } } as unknown as Event);
    const consultas: DataGridServerQuery[] = [];
    component.consultaChange.subscribe((consulta) => consultas.push(consulta));

    component.cambiarVista('todos');

    expect(consultas.at(-1)?.page).toBe(1);
    expect(grilla().selectedRows).toEqual([]);
  });

  it('descargar el resultado pide todas las filas; si no se pudo, no descarga', async () => {
    const leerTodas = vi.fn().mockResolvedValue(null);
    await poner({ pagina: pagina([fila({})], { total: 90 }), leerTodas });
    const evento = { scope: 'filtered', rows: [fila({})], columns: [] } as never;

    await expect(component.exportEmpleados(evento)).resolves.toBeUndefined();
    expect(leerTodas).toHaveBeenCalledOnce();
  });

  it('el estado se ve solo cuando no es Activo', async () => {
    await poner({
      pagina: pagina([
        fila({ id: 1, estado: 'activo', ...APTA }),
        fila({ id: 2, estado: 'suspendido', ...APTA }),
      ]),
    });
    const estados = raiz().querySelectorAll('table [data-testid="empleado-estado"]');
    expect([...estados].map((e) => e.textContent?.trim())).toEqual(['Suspendido']);
  });

  it('sin empleados ofrece agregar solo a quien puede editar', async () => {
    const pedidos = vi.fn();
    component.createEmpleado.subscribe(pedidos);
    const boton = () =>
      [...raiz().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Agregar empleado');
    expect(raiz().textContent).toContain('Aún no hay empleados');
    expect(raiz().textContent).not.toContain('planilla');
    boton()!.click();
    expect(pedidos).toHaveBeenCalledOnce();

    await poner({ puedeEditar: false });
    expect(raiz().textContent).toContain('Aún no hay empleados');
    expect(boton()).toBeUndefined();
  });

  it('desde una pestaña vacía lleva a Todos', async () => {
    const vistas: string[] = [];
    component.vistaChange.subscribe((vista) => vistas.push(vista));
    await poner({ vista: 'alta', pagina: pagina([], { vistas: { activos: 1, alta: 0, todos: 1 } }) });
    expect(raiz().textContent).toContain('Nadie en alta');
    [...raiz().querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Ver en Todos')!
      .click();
    expect(vistas).toEqual(['todos']);
  });

  it('marca la fila de la ficha abierta', async () => {
    await poner({ pagina: pagina([fila({ id: 1 }), fila({ id: 2 })]), idAbierto: 2 });
    expect(raiz().querySelectorAll('tr[data-fila-abierta]')).toHaveLength(1);
  });
});
