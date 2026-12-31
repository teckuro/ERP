import { importProvidersFrom, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ChevronRight, Home } from 'lucide-angular/src/icons';

import { Subject } from 'rxjs';

import type { DataGridBulkActionEvent } from '../../../../shared/components/ui/data-grid';
import type { EmpleadoListado, NominaDePersona } from '../../models/empleado-listado.model';
import { PAGINA_VACIA, type PaginaEmpleados } from '../../models/empleado-listado-pagina.model';
import { EmpleadosService } from '../../services/empleados.service';
import type { VecinosFicha } from '../../rules/vecinos-ficha.rules';
import type { FichaEmpleadoContainer } from '../ficha-empleado-container/ficha-empleado-container';
import type { VentanaFlujoContainer } from '../ventana-flujo-container/ventana-flujo-container';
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
  const listarPagina = vi.fn();

  const pagina = (
    filas: EmpleadoListado[],
    over: Partial<PaginaEmpleados> = {},
  ): PaginaEmpleados => ({
    ...PAGINA_VACIA,
    filas,
    total: filas.length,
    ids: filas.map(({ id }) => id),
    vistas: { activos: filas.length, alta: 0, todos: filas.length },
    ...over,
  });
  const terminar = () => new Promise((listo) => setTimeout(listo));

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
    localStorage.clear();
    listarPagina.mockReset().mockResolvedValue(pagina([]));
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
            listarPagina,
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
    activar.mockResolvedValue({ aptas: [3], sinNomina: [], fichasIncompletas: [5] });

    await component.manejarAccionMasiva(masiva('activo', [ana, marta, tomas]));

    expect(activar).toHaveBeenCalledWith([marta, tomas], expect.any(String));
    expect(actualizar).not.toHaveBeenCalled();
    expect(component.omitidos().fichasIncompletas).toEqual(['Tomás Leiva']);
    expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'partial', processed: 2, total: 3 });
  });

  describe('lectura de la lista', () => {
    const consulta = (page: number) => ({
      page,
      pageSize: 25,
      filterValues: { cargo: ['Analista'] },
      orden: { columnId: 'cargo', direction: 'desc' as const },
    });
    const pedidas = () => listarPagina.mock.calls.map(([pedida]) => pedida);
    // Con llaves: si `beforeEach` devuelve la función, Vitest la llama al terminar la prueba.
    beforeEach(() => {
      listarPagina.mockClear();
    });

    it('al abrir pide una sola página de activos, por nombre', async () => {
      listarPagina.mockClear();
      const otra = TestBed.createComponent(ListadoEmpleadosContainer);
      await otra.whenStable();
      await terminar();
      expect(pedidas()).toHaveLength(1);
      expect(pedidas()[0]).toMatchObject({
        vista: 'activos',
        pagina: 1,
        orden: { columnId: 'nombre', direction: 'asc' },
      });
      expect(otra.componentInstance.cargando()).toBe(false);
    });

    it('cambiar de pestaña y volver a la primera página piden una sola vez', async () => {
      component.alCambiarConsulta(consulta(1));
      component.cambiarVista('alta');
      expect(component.actualizando()).toBe(true);
      await terminar();

      expect(pedidas()).toEqual([
        expect.objectContaining({
          vista: 'alta',
          filtros: { cargo: ['Analista'] },
          orden: { columnId: 'cargo', direction: 'desc' },
          pagina: 1,
          porPagina: 25,
        }),
      ]);
      expect(component.actualizando()).toBe(false);
    });

    it('una respuesta atrasada no pisa a la última', async () => {
      let responderPrimera!: (valor: PaginaEmpleados) => void;
      listarPagina.mockImplementationOnce(
        () => new Promise((listo) => (responderPrimera = listo)),
      );
      component.alCambiarConsulta(consulta(1));
      await terminar();
      let responderUltima!: (valor: PaginaEmpleados) => void;
      listarPagina.mockImplementationOnce(() => new Promise((listo) => (responderUltima = listo)));
      component.alCambiarConsulta(consulta(2));
      await terminar();
      responderPrimera(pagina([ana]));
      await terminar();
      expect(component.pagina().ids).toEqual([]);
      expect(component.actualizando()).toBe(true);

      responderUltima(pagina([luis]));
      await terminar();
      expect(component.pagina().ids).toEqual([2]);
      expect(component.actualizando()).toBe(false);
    });

    it('cambiar rápido entre pestañas no acumula consultas: lee la primera y la última', async () => {
      let responder!: (valor: PaginaEmpleados) => void;
      listarPagina.mockImplementationOnce(() => new Promise((listo) => (responder = listo)));
      component.alCambiarConsulta(consulta(1));
      await terminar();
      for (const vista of ['alta', 'todos', 'activos', 'alta', 'todos'] as const) {
        component.cambiarVista(vista);
        await terminar();
      }
      expect(pedidas()).toHaveLength(1);

      listarPagina.mockResolvedValue(pagina([ana, luis]));
      responder(pagina([ana]));
      await terminar();

      expect(pedidas().map(({ vista }) => vista)).toEqual(['activos', 'todos']);
      expect(component.pagina().ids).toEqual([1, 2]);
      expect(component.actualizando()).toBe(false);
    });

    it('si falla una consulta ya reemplazada no muestra su error', async () => {
      let fallar!: (error: Error) => void;
      listarPagina.mockImplementationOnce(() => new Promise((_listo, mal) => (fallar = mal)));
      component.alCambiarConsulta(consulta(1));
      await terminar();
      listarPagina.mockResolvedValue(pagina([luis]));
      component.cambiarVista('todos');
      await terminar();
      fallar(new Error('canceling statement due to statement timeout'));
      await terminar();

      expect(component.mensajeError()).toBeNull();
      expect(component.pagina().ids).toEqual([2]);
    });

    it('si la página dejó de existir muestra la última que queda', async () => {
      listarPagina
        .mockResolvedValueOnce(pagina([], { total: 30 }))
        .mockResolvedValueOnce(pagina([ana], { total: 30 }));
      component.alCambiarConsulta(consulta(3));
      await terminar();

      expect(pedidas().map((pedida) => pedida.pagina)).toEqual([3, 2]);
      expect(component.pagina().ids).toEqual([1]);
    });

    it('si falla lo dice, y «Reintentar» repite la misma consulta', async () => {
      listarPagina.mockRejectedValueOnce(new Error('Failed to fetch'));
      component.alCambiarConsulta(consulta(2));
      await terminar();
      expect(component.mensajeError()).toBeTruthy();
      expect(component.actualizando()).toBe(false);

      listarPagina.mockResolvedValue(pagina([ana]));
      await component.cargarEmpleados();
      expect(component.mensajeError()).toBeNull();
      expect(pedidas()[1]).toEqual(pedidas()[0]);
    });

    it('el estado de todo el resultado cambia solo a quienes se veían al pedirlo', async () => {
      listarPagina.mockResolvedValue(pagina([ana], { ids: [1, 2], total: 2 }));
      component.alCambiarConsulta(consulta(1));
      await terminar();
      const nueva = { ...luis, id: 9, nombre: 'Persona nueva' } as EmpleadoListado;
      listarPagina.mockResolvedValue(pagina([ana, luis, nueva]));

      await component.manejarAccionMasiva({ ...masiva('inactivo', [ana]), scope: 'all-filtered' });

      expect(pedidas()[1]).toMatchObject({ pagina: 1, porPagina: null, vista: 'activos' });
      expect(actualizar).toHaveBeenCalledWith([1, 2], 'inactivo');
      expect(component.resultadoAccionMasiva()).toMatchObject({ processed: 2, total: 2 });
    });

    it('si no puede leer a todos no cambia a nadie', async () => {
      listarPagina.mockRejectedValue(new Error('Failed to fetch'));
      await component.manejarAccionMasiva({ ...masiva('inactivo', [ana]), scope: 'all-filtered' });

      expect(actualizar).not.toHaveBeenCalled();
      expect(component.resultadoAccionMasiva()).toMatchObject({ status: 'error', processed: 0 });
    });

    it('si no puede leer todo para descargar, avisa', async () => {
      listarPagina.mockRejectedValue(new Error('Failed to fetch'));
      expect(await component.leerTodas()).toBeNull();
      expect(component.errorDescarga()).toBeTruthy();
      expect(component.descargando()).toBe(false);
    });

    it('después de cambiar un estado vuelve a leer la lista', async () => {
      await component.manejarAccionMasiva(masiva('inactivo', [ana]));
      await terminar();
      expect(listarPagina).toHaveBeenCalledOnce();
    });
  });

  it('reactivar desde el menú usa la activación con la regla de aptitud (E7)', async () => {
    component.empleadoPorReactivar.set(marta);

    await component.confirmarReactivar();

    expect(activar).toHaveBeenCalledWith([marta], expect.any(String));
    expect(component.empleadoPorReactivar()).toBeNull();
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
      component.pagina.set(pagina([pedro, ana, luis]));
      const { empleadoId, vecinos } = abrirFicha(false, 1);
      TestBed.tick();
      expect(vecinos()).toEqual({ posicion: 2, total: 3, anterior: 4, siguiente: 2 });
      expect(component.idAbierto()).toBe(1);

      empleadoId.set(2);
      TestBed.tick();
      expect(vecinos()).toEqual({ posicion: 3, total: 3, anterior: 1, siguiente: null });

      // Quien sale del resultado (se desactivó) conserva a sus vecinos para seguir recorriendo.
      component.pagina.set(pagina([pedro, ana]));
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
      component.pagina.set(pagina([ana, luis]));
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

    it('al cerrar vuelve a leer el listado solo si la ficha guardó algo', async () => {
      listarPagina.mockClear();
      abrirFicha(false);
      component.alCerrarFicha();
      await terminar();
      expect(listarPagina).not.toHaveBeenCalled();

      abrirFicha(true);
      component.alCerrarFicha();
      await terminar();
      expect(listarPagina).toHaveBeenCalledOnce();
    });

    it('al cerrar la ventana de un trámite vuelve a leer el listado', async () => {
      listarPagina.mockClear();
      component.alAbrir({ cerrar: vi.fn() } as unknown as VentanaFlujoContainer);
      expect(component.idAbierto()).toBeNull();
      component.alCerrar();
      await terminar();
      expect(listarPagina).toHaveBeenCalledOnce();
    });
  });
});
