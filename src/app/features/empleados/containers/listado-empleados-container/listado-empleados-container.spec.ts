import { importProvidersFrom, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight, Home } from 'lucide-angular/src/icons';

import { Subject } from 'rxjs';

import type { DataGridBulkActionEvent } from '../../../../shared/components/ui/data-grid';
import type { EmpleadoListado, NominaDePersona } from '../../models/empleado-listado.model';
import { EmpleadosService } from '../../services/empleados.service';
import type { VecinosFicha } from '../../rules/vecinos-ficha.rules';
import type { FichaEmpleadoContainer } from '../ficha-empleado-container/ficha-empleado-container';
import { ListadoEmpleadosContainer } from './listado-empleados-container';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';

describe('ListadoEmpleadosContainer', () => {
  let component: ListadoEmpleadosContainer;
  let fixture: ComponentFixture<ListadoEmpleadosContainer>;

  const base = { cargo: 'Analista', fechaIngreso: '2024-01-15', departamento: 'Operaciones' };
  const ana = { ...base, id: 1, nombre: 'Ana Rojas', estado: 'activo', pasoAltaAvanzada: null } as EmpleadoListado;
  const luis = { ...base, id: 2, nombre: 'Luis Soto', estado: 'activo', pasoAltaAvanzada: null } as EmpleadoListado;
  const marta = {
    ...base,
    id: 3,
    nombre: 'Marta Díaz',
    estado: 'inactivo',
    estadoFicha: 'INCOMPLETO',
    aptoParaRemuneraciones: false,
    pasoAltaAvanzada: null,
  } as EmpleadoListado;
  const pedro = { ...base, id: 4, nombre: 'Pedro Vera', estado: 'en_proceso', pasoAltaAvanzada: 2 } as EmpleadoListado;
  const actualizar = vi.fn();
  const activar = vi.fn();
  const sinDatosTermino = vi.fn();
  const listarNominas = vi.fn();

  const masiva = (value: string, rows: EmpleadoListado[]): DataGridBulkActionEvent<EmpleadoListado> => ({
    action: 'cambio',
    value,
    label: value,
    rows,
  });
  const enNomina = (id: number): Map<number, NominaDePersona[]> =>
    new Map([[id, [{ periodo: '2026-06', estado: 'calculada' }]]]);

  beforeEach(async () => {
    actualizar.mockReset().mockImplementation(async (ids: number[]) => ids);
    activar.mockReset().mockImplementation(async (empleados: EmpleadoListado[]) => ({
      aptas: empleados.map((empleado) => empleado.id),
      sinNomina: [],
      fichasIncompletas: [],
    }));
    listarNominas.mockReset().mockResolvedValue(new Map());
    sinDatosTermino.mockReset().mockResolvedValue([]);

    await TestBed.configureTestingModule({
      imports: [ListadoEmpleadosContainer],
      providers: [
        provideErpPermisosStub(),
        provideRouter([]),
        importProvidersFrom(LucideAngularModule.pick({ Home, ChevronRight })),
        {
          provide: EmpleadosService,
          useValue: {
            listarConCompletitud: async () => [],
            actualizarEstadoPersonas: actualizar,
            activarPersonas: activar,
            sinDatosDeTermino: sinDatosTermino,
            listarNominasDePersonas: listarNominas,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ListadoEmpleadosContainer);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('desactivar en masa omite a quienes están en nóminas abiertas e informa quiénes son', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [ana, luis]));

    expect(listarNominas).toHaveBeenCalledWith([1, 2]);
    expect(actualizar).toHaveBeenCalledWith([1], 'inactivo');
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'partial', processed: 1, total: 2 });
    expect(component.omitidos().enNominasSinCerrar).toEqual([
      { id: 2, nombre: 'Luis Soto', periodos: ['2026-06'] },
    ]);
  });

  it('el detalle de los omitidos se muestra en pantalla', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [ana, luis]));
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();

    const texto = (fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')?.textContent;
    expect(texto).toContain('No todos quedaron en Inactivo');
    expect(texto).toContain('Están en nóminas sin cerrar');
    expect(texto).toContain('Luis Soto: Junio 2026');
  });

  it('si todos están en nóminas abiertas no escribe nada', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('inactivo', [luis]));

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0, total: 1 });
  });

  it('si no se pueden revisar las nóminas no desactiva a nadie', async () => {
    listarNominas.mockRejectedValue(new Error('Failed to fetch'));

    await component.manejarAccionMasiva(masiva('inactivo', [ana]));

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0 });
    expect(component.cargandoAccionMasiva()).toBe(false);
  });

  it('suspender o desvincular también revisa las nóminas sin cerrar', async () => {
    listarNominas.mockResolvedValue(enNomina(2));

    await component.manejarAccionMasiva(masiva('suspendido', [luis]));

    expect(listarNominas).toHaveBeenCalledWith([2]);
    expect(actualizar).not.toHaveBeenCalled();
  });

  it('desvincular exige fecha de término y causal en el contrato', async () => {
    sinDatosTermino.mockResolvedValue([2]);

    await component.manejarAccionMasiva(masiva('desvinculado', [ana, luis]));

    expect(listarNominas).toHaveBeenCalledWith([1]);
    expect(actualizar).toHaveBeenCalledWith([1], 'desvinculado');
    expect(component.omitidos().sinDatosTermino).toEqual(['Luis Soto']);
  });

  it('no toca a quienes ya están en el estado pedido', async () => {
    await component.manejarAccionMasiva(masiva('inactivo', [marta]));

    expect(listarNominas).not.toHaveBeenCalled();
    expect(actualizar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({
      status: 'success',
      message: 'El empleado ya estaba en Inactivo.',
    });
  });

  it('omite las altas sin terminar y lo informa', async () => {
    await component.manejarAccionMasiva(masiva('suspendido', [ana, pedro]));

    expect(actualizar).toHaveBeenCalledWith([1], 'suspendido');
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'partial', processed: 1, total: 2 });
    expect(component.omitidos().conAltaPendiente).toEqual(['Pedro Vera']);
  });

  it('activar exige la ficha completa y deja aptas a las activadas', async () => {
    const tomas = { ...marta, id: 5, nombre: 'Tomás Leiva' } as EmpleadoListado;
    component.empleados.set([ana, marta, tomas]);
    activar.mockResolvedValue({ aptas: [3], sinNomina: [], fichasIncompletas: [5] });

    await component.manejarAccionMasiva(masiva('activo', [ana, marta, tomas]));

    expect(activar).toHaveBeenCalledWith([marta, tomas], expect.any(String));
    expect(actualizar).not.toHaveBeenCalled();
    expect(component.omitidos().fichasIncompletas).toEqual(['Tomás Leiva']);
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'partial', processed: 2, total: 3 });
    expect(component.empleados().find((empleado) => empleado.id === 3)).toMatchObject({
      estado: 'activo',
      estadoFicha: 'VALIDO',
      aptoParaRemuneraciones: true,
    });
  });

  it('pestañas: Activos, En alta y Todos (E5)', () => {
    component.empleados.set([ana, marta, pedro]);

    expect(component.empleadosVisibles().map((e) => e.id)).toEqual([1]);
    component.vista.set('alta');
    expect(component.empleadosVisibles().map((e) => e.id)).toEqual([4]);
    component.vista.set('todos');
    expect(component.empleadosVisibles().map((e) => e.id)).toEqual([1, 3, 4]);
  });

  it('reactivar desde el menú usa la activación con la regla de aptitud (E7)', async () => {
    component.empleados.set([marta]);
    component.empleadoPorReactivar.set(marta);

    await component.confirmarReactivar();

    expect(activar).toHaveBeenCalledWith([marta], expect.any(String));
    expect(component.empleadoPorReactivar()).toBeNull();
    expect(component.empleados()[0].estado).toBe('activo');
  });

  it('una acción sin estado conocido no escribe nada', async () => {
    await component.manejarAccionMasiva(masiva('otro', [ana]));

    expect(actualizar).not.toHaveBeenCalled();
    expect(activar).not.toHaveBeenCalled();
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0 });
  });

  it('desde el menú de la fila: bloquea con motivo o pide confirmación', async () => {
    listarNominas.mockResolvedValue(enNomina(2));
    await component.solicitarDesactivar(luis);
    expect(component.motivoBloqueoDesactivar()).toContain('Junio 2026');
    expect(component.empleadoPorDesactivar()).toBeNull();

    await component.solicitarDesactivar(ana);
    expect(component.empleadoPorDesactivar()).toBe(ana);
  });

  it('al confirmar vuelve a revisar, por si la nómina cambió mientras tanto', async () => {
    await component.solicitarDesactivar(luis);
    listarNominas.mockResolvedValue(enNomina(2));
    await component.confirmarDesactivar();

    expect(actualizar).not.toHaveBeenCalled();
    expect(component.omitidos().enNominasSinCerrar).toHaveLength(1);
  });

  describe('ficha abierta como panel', () => {
    function abrirFicha(huboCambios: boolean, id = 1) {
      const desactivar = new Subject<EmpleadoListado>();
      const reactivar = new Subject<EmpleadoListado>();
      const mostrarResultado = vi.fn().mockResolvedValue(undefined);
      const empleadoId = signal(id);
      const vecinos = signal<VecinosFicha | null>(null);
      component.alAbrirFicha({
        desactivar,
        reactivar,
        mostrarResultado,
        huboCambios: () => huboCambios,
        empleadoId,
        vecinos,
      } as unknown as FichaEmpleadoContainer);
      return { desactivar, reactivar, mostrarResultado, empleadoId, vecinos };
    }

    it('la ficha avanza por el resultado de la lista, en su orden', () => {
      component.filasVisibles.set([pedro, ana, luis]);
      const { empleadoId, vecinos } = abrirFicha(false, 1);
      TestBed.tick();
      expect(vecinos()).toEqual({ posicion: 2, total: 3, anterior: 4, siguiente: 2 });
      expect(component.idAbierto()).toBe(1);

      empleadoId.set(2);
      TestBed.tick();
      expect(vecinos()).toEqual({ posicion: 3, total: 3, anterior: 1, siguiente: null });

      // Quien sale del resultado (se desactivó) conserva a sus vecinos para seguir recorriendo.
      component.filasVisibles.set([pedro, ana]);
      TestBed.tick();
      expect(vecinos()).toEqual({ posicion: 3, total: 3, anterior: 1, siguiente: null });

      // Otra persona que nunca estuvo en el resultado no tiene a quién seguir.
      empleadoId.set(99);
      TestBed.tick();
      expect(vecinos()).toBeNull();
    });

    it('el resultado de una persona no se muestra en la ficha de otra', async () => {
      const { empleadoId, mostrarResultado } = abrirFicha(false, 1);
      const accion = component.manejarAccionMasiva({
        action: 'deactivate',
        value: 'inactivo',
        rows: [ana],
      });
      empleadoId.set(2);
      await accion;
      expect(component.resultadoAccionMasiva()).not.toBeNull();
      expect(mostrarResultado).not.toHaveBeenCalled();
    });

    it('con un enlace directo no hay anterior ni siguiente, aunque la lista cargue después', () => {
      component.cargando.set(true);
      const { vecinos } = abrirFicha(false, 1);
      component.cargando.set(false);
      component.filasVisibles.set([ana, luis]);
      TestBed.tick();
      expect(vecinos()).toBeNull();
      expect(component.idAbierto()).toBe(1);
    });

    it('desactivar y reactivar usan las mismas revisiones que la fila', () => {
      const solicitar = vi.spyOn(component, 'solicitarDesactivar').mockResolvedValue();
      const { desactivar, reactivar } = abrirFicha(false);

      desactivar.next(ana);
      reactivar.next(marta);

      expect(solicitar).toHaveBeenCalledWith(ana);
      expect(component.empleadoPorReactivar()).toBe(marta);
    });

    it('al cerrar vuelve a leer el listado solo si la ficha guardó algo', () => {
      const cargar = vi.spyOn(component, 'cargarEmpleados').mockResolvedValue();
      abrirFicha(false);
      component.alCerrarFicha();
      expect(cargar).not.toHaveBeenCalled();

      abrirFicha(true);
      component.alCerrarFicha();
      expect(cargar).toHaveBeenCalledOnce();
    });
  });
});
