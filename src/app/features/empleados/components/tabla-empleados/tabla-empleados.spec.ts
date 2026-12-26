import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { DataGridComponent } from '../../../../shared/components/ui/data-grid';
import { EmpleadoListado } from '../../models/empleado-listado.model';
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

describe('TablaEmpleadosComponent', () => {
  const persistenceKey = 'empleados.data-grid.v2';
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

  it('Apto: estado Activo y ficha Completa', () => {
    const e = fila({
      estado: 'activo',
      estadoFicha: 'VALIDO',
      aptoParaRemuneraciones: true,
      pasoAltaAvanzada: null,
    });

    expect(component.labelEstadoVisual(e)).toBe('Activo');
    expect(component.pendingLabel(e)).toBe('Completa');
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
    fixture.componentRef.setInput('empleados', [
      fila({ id: 7, nombre: 'Ana Rojas', estado: 'activo', estadoFicha: 'VALIDO' }),
    ]);
    await fixture.whenStable();

    const enlace = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '[data-testid="abrir-ficha-nombre"]',
    );
    expect(enlace?.textContent?.trim()).toBe('Ana Rojas');
    expect(enlace?.getAttribute('href')).toBe('/empleados/7');
  });

  it('cargo y departamento largos pasan a otra línea para no tapar el sueldo', async () => {
    fixture.componentRef.setInput('empleados', [
      fila({ cargo: 'Asistente administrativa', departamento: 'Administración y finanzas' }),
    ]);
    await fixture.whenStable();
    const textos = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('td.empleado-texto-completo'),
    ].map((celda) => celda.textContent?.trim());

    expect(textos).toEqual(['Asistente administrativa', 'Administración y finanzas']);
  });

  it('las acciones son íconos por fila y el perfil de consulta solo puede ver', async () => {
    fixture.componentRef.setInput('empleados', [
      fila({ id: 7, nombre: 'Ana Rojas', estado: 'activo', estadoFicha: 'VALIDO' }),
      fila({ id: 8, nombre: 'Luis Soto', estado: 'inactivo', estadoFicha: 'INCOMPLETO' }),
    ]);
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

  it('deja filtros persistidos como borrador cuando no hay empleados', async () => {
    fixture.destroy();
    localStorage.setItem(
      persistenceKey,
      JSON.stringify({
        filterValues: { busqueda: 'Ana', estado: 'activo' },
        pageSize: 10,
        sortColumnId: '',
        sortDirection: 'asc',
        visibleColumnIds: [],
      }),
    );

    fixture = TestBed.createComponent(TablaEmpleadosComponent);
    component = fixture.componentInstance;
    component.empleados = [];
    component.loading = false;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const grid = fixture.debugElement.query(By.directive(DataGridComponent))
      .componentInstance as DataGridComponent<EmpleadoListado>;

    expect(grid.hasActiveFilters).toBeFalsy();
    expect(grid.hasActiveDraftFilters).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.data-grid-filter-panel')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Aún no hay empleados registrados.');
  });
});
