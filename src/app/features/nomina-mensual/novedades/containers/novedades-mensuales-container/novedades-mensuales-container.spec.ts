import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../../../core/auth/testing/erp-permisos.stub';
import { PeriodoActivoService } from '../../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../../layout/shell-page-context.service';
import { EmpleadosService } from '../../../../empleados/services/empleados.service';
import { HaberesDescuentosService } from '../../../../haberes-descuentos/services/haberes-descuentos.service';
import { ParametrosGeneralesService } from '../../../../parametros-generales/services/parametros-generales.service';
import { buildNominaFlowQueryParams } from '../../../rules/proceso-mensual-flow-nav.rules';
import type { FormularioMovimiento } from '../../models/movimiento-vista.model';
import { formularioInicial } from '../../rules/movimiento-registro.rules';
import { NovedadesMensualesService } from '../../services/novedades-mensuales.service';
import { RegistroMovimientosService } from '../../services/registro-movimientos.service';
import {
  CONCEPTO_DESCUENTO,
  conceptoFicticio,
  empleadoFicticio,
  filaAsignacion,
  novedadFicticia,
} from '../../testing/movimientos.fixtures';
import { NovedadesMensualesContainer } from './novedades-mensuales-container';

const PENDIENTE = novedadFicticia({ idNovedad: 7, estado: 'pendiente_revision' });

describe('NovedadesMensualesContainer', () => {
  let fixture: ComponentFixture<NovedadesMensualesContainer>;
  let novedades: Record<
    'listarNovedadesPeriodo' | 'autorizarNovedad' | 'rechazarNovedad' | 'eliminarSoloBorrador',
    ReturnType<typeof vi.fn>
  >;
  let registro: Record<
    'registrar' | 'importar' | 'actualizar' | 'terminarOAnular',
    ReturnType<typeof vi.fn>
  >;
  let empleados: { listarParaNomina: ReturnType<typeof vi.fn> };
  let parametros: { listar: ReturnType<typeof vi.fn> };

  const host = () => fixture.nativeElement as HTMLElement;
  const pantalla = () => fixture.componentInstance;
  const dialogo = () => host().querySelector<HTMLElement>('[role="dialog"]');
  const estable = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const formulario = (datos: Partial<FormularioMovimiento> = {}): FormularioMovimiento => ({
    ...formularioInicial('mes', '2026-12'),
    personas: [1],
    idConcepto: 5,
    monto: 80_000,
    ...datos,
  });

  async function crear(
    opciones: { soloConsulta?: boolean; ruta?: Record<string, string> } = {},
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [NovedadesMensualesContainer],
      providers: [
        provideErpPermisosStub({ soloConsulta: opciones.soloConsulta ?? false }),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParams: of(opciones.ruta ?? {}) } },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 'usuario-1' }) } },
        { provide: NovedadesMensualesService, useValue: novedades },
        { provide: RegistroMovimientosService, useValue: registro },
        { provide: EmpleadosService, useValue: empleados },
        { provide: ParametrosGeneralesService, useValue: parametros },
        {
          provide: HaberesDescuentosService,
          useValue: {
            listarConceptos: vi.fn().mockResolvedValue([conceptoFicticio(), CONCEPTO_DESCUENTO]),
            listarAsignacionesParaPrevalidacionMensual: vi
              .fn()
              .mockResolvedValue([filaAsignacion()]),
            listarContratosPersona: vi.fn().mockResolvedValue([]),
          },
        },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-12');
    fixture = TestBed.createComponent(NovedadesMensualesContainer);
    await estable();
  }

  beforeEach(() => {
    localStorage.clear();
    novedades = {
      listarNovedadesPeriodo: vi.fn().mockResolvedValue([PENDIENTE]),
      autorizarNovedad: vi.fn().mockResolvedValue(PENDIENTE),
      rechazarNovedad: vi.fn().mockResolvedValue(PENDIENTE),
      eliminarSoloBorrador: vi.fn().mockResolvedValue(undefined),
    };
    registro = {
      registrar: vi.fn().mockResolvedValue({ guardados: 1, fallos: [] }),
      importar: vi.fn().mockResolvedValue({ guardados: 2, fallos: [] }),
      actualizar: vi.fn().mockResolvedValue(undefined),
      terminarOAnular: vi.fn().mockResolvedValue(undefined),
    };
    empleados = {
      listarParaNomina: vi
        .fn()
        .mockResolvedValue([
          empleadoFicticio(),
          empleadoFicticio({ id: 2, nombre: 'Luis Prueba Soto', rut: '22.222.222-2' }),
        ]),
    };
    parametros = { listar: vi.fn().mockResolvedValue([{ uf: 40_000, utm: 70_000 }]) };
  });

  describe('carga', () => {
    it('junta lo del mes y lo que se repite en una fila por trabajador', async () => {
      await crear();

      const [ana, luis] = pantalla().trabajadores();
      expect(ana).toMatchObject({ suma: 80_000, descuenta: 45_300, estado: 'autorizar' });
      expect(luis).toMatchObject({ suma: 0, descuenta: 0, estado: 'sin' });
      expect(host().textContent).toContain('Ana Prueba Rojas');
    });

    it('si falla, muestra un mensaje traducido y permite reintentar', async () => {
      novedades.listarNovedadesPeriodo.mockRejectedValueOnce(
        new TypeError("Cannot read properties of null (reading 'trim')"),
      );
      await crear();

      expect(pantalla().errorCarga()).not.toBe('');
      expect(host().textContent).not.toContain('Cannot read');
      await pantalla().cargar();
      expect(pantalla().errorCarga()).toBe('');
    });

    it('sin UF ni UTM la pantalla funciona igual', async () => {
      parametros.listar.mockRejectedValue(new Error('sin parámetros'));
      await crear();

      expect(pantalla().errorCarga()).toBe('');
      expect(pantalla().movimientos()).toHaveLength(2);
    });

    it('al cambiar el período vuelve a cargar y descarta la respuesta atrasada', async () => {
      await crear();
      let responder: (valor: unknown) => void = () => undefined;
      novedades.listarNovedadesPeriodo.mockReturnValueOnce(
        new Promise((resolver) => (responder = resolver)),
      );
      const atrasada = pantalla().cargar();
      novedades.listarNovedadesPeriodo.mockResolvedValue([]);
      pantalla().verTrabajador(1);
      TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-11');
      await estable();
      responder([PENDIENTE]);
      await atrasada;

      expect(novedades.listarNovedadesPeriodo).toHaveBeenLastCalledWith('2026-11');
      expect(pantalla().panel()).toBeNull();
      expect(
        pantalla()
          .movimientos()
          .filter((m) => m.novedad),
      ).toHaveLength(0);
    });
  });

  it('avisa en la cabecera lo que falta autorizar y lleva a revisarlo', async () => {
    await crear();
    const aviso = TestBed.inject(ShellPageContextService).context().aviso;

    expect(aviso).toMatchObject({ titulo: 'Falta autorizar 1 movimiento', cantidad: 1 });
    aviso?.accion?.ejecutar();
    fixture.detectChanges();
    expect(dialogo()?.textContent).toContain('Bono de producción');
  });

  it('con permiso de solo consulta no se puede registrar, importar ni autorizar', async () => {
    await crear({ soloConsulta: true });
    pantalla().verMovimiento(pantalla().movimientos()[0]);
    fixture.detectChanges();

    expect(host().textContent).not.toContain('Registrar movimiento');
    expect(host().querySelector('[aria-label="Importar desde un archivo"]')).toBeNull();
    expect(host().querySelector('[data-testid^="movimiento-"]')).toBeNull();
  });

  it('las flechas de la cabecera cambian el mes y recargan la lista', async () => {
    await crear();
    const mes = TestBed.inject(ShellPageContextService).mes();
    expect(mes?.etiqueta).toBe('Diciembre 2026');

    mes?.anterior?.();
    await fixture.whenStable();

    expect(pantalla().periodo()).toBe('2026-11');
    expect(novedades.listarNovedadesPeriodo).toHaveBeenLastCalledWith('2026-11');
  });

  describe('desde la nómina', () => {
    const ruta = () =>
      Object.fromEntries(
        Object.entries(buildNominaFlowQueryParams('2026-11', 1)).map(([k, v]) => [k, String(v)]),
      );

    it('usa su período y abre a la persona, con el regreso a la nómina', async () => {
      await crear({ ruta: ruta() });

      expect(pantalla().periodo()).toBe('2026-11');
      expect(dialogo()?.textContent).toContain('Ana Prueba Rojas');
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      pantalla().volverANomina();
      expect(navegar).toHaveBeenCalledWith(pantalla().rutaNomina());
    });

    it('al actualizar la lista no vuelve a abrir el panel ya cerrado', async () => {
      await crear({ ruta: ruta() });
      pantalla().cerrarPanel();
      await pantalla().cargar();

      expect(pantalla().panel()).toBeNull();
    });
  });

  describe('registrar', () => {
    it('guarda con el período y el usuario, recarga y confirma', async () => {
      await crear();
      pantalla().registrar([1]);
      await pantalla().guardar(formulario());

      expect(registro.registrar).toHaveBeenCalledWith(formulario(), {
        periodo: '2026-12',
        usuario: 'usuario-1',
        concepto: conceptoFicticio(),
      });
      expect(novedades.listarNovedadesPeriodo).toHaveBeenCalledTimes(2);
      expect(pantalla().panel()).toBeNull();
      expect(pantalla().avisoBreve()).toBe('Movimiento registrado');
    });

    it('si se abrió desde una persona, vuelve a ella', async () => {
      await crear();
      pantalla().registrar([1], true);
      await pantalla().guardar(formulario());

      expect(pantalla().panel()).toEqual({ tipo: 'trabajador', idPersona: 1 });
    });

    it('si falla para algunas, deja solo a esas para no duplicar al reintentar', async () => {
      registro.registrar.mockResolvedValue({
        guardados: 1,
        fallos: [{ idPersona: 2, motivo: 'Ya tiene este concepto.' }],
      });
      await crear();
      pantalla().registrar([1, 2]);
      await pantalla().guardar(formulario({ personas: [1, 2] }));

      expect(pantalla().panel()).toMatchObject({ tipo: 'registro', personas: [2] });
      expect(pantalla().errorPanel()).toContain('Se registró a 1');
      expect(pantalla().avisoBreve()).toBe('');
    });

    it('dos toques seguidos guardan una sola vez', async () => {
      await crear();
      pantalla().registrar([1]);
      await Promise.all([pantalla().guardar(formulario()), pantalla().guardar(formulario())]);

      expect(registro.registrar).toHaveBeenCalledTimes(1);
    });
  });

  describe('decidir', () => {
    it('autoriza con el motivo y vuelve a la persona', async () => {
      await crear();
      pantalla().verMovimiento(pantalla().movimientos()[0], true);
      await pantalla().decidir({ accion: 'autorizar', motivo: 'Planilla firmada' });

      expect(novedades.autorizarNovedad).toHaveBeenCalledWith(7, 'usuario-1', 'Planilla firmada');
      expect(pantalla().panel()).toEqual({ tipo: 'trabajador', idPersona: 1 });
      expect(pantalla().avisoBreve()).toBe('Movimiento autorizado');
    });

    it('si la base lo rechaza por permisos, el panel sigue abierto con el motivo', async () => {
      novedades.autorizarNovedad.mockRejectedValue({
        code: '42501',
        message: 'row-level security',
      });
      await crear();
      pantalla().verMovimiento(pantalla().movimientos()[0]);
      await pantalla().decidir({ accion: 'autorizar', motivo: '' });

      expect(pantalla().panel()?.tipo).toBe('detalle');
      expect(pantalla().errorPanel()).not.toBe('');
      expect(pantalla().errorPanel()).not.toContain('row-level');
      expect(pantalla().guardando()).toBe(false);
    });

    it('termina lo que se repite', async () => {
      await crear();
      const fijo = pantalla()
        .movimientos()
        .find((m) => m.asignacion)!;
      pantalla().verMovimiento(fijo);
      await pantalla().decidir({ accion: 'terminar', motivo: '' });

      expect(registro.terminarOAnular).toHaveBeenCalledWith(fijo, '2026-12');
    });
  });

  it('editar guarda sobre el mismo movimiento y vuelve al detalle', async () => {
    await crear();
    const [movimiento] = pantalla().movimientos();
    pantalla().verMovimiento(movimiento);
    pantalla().editar(movimiento);
    await pantalla().guardar(formulario({ monto: 90_000 }));

    expect(registro.actualizar.mock.calls[0][0]).toBe(movimiento);
    expect(registro.registrar).not.toHaveBeenCalled();
    expect(pantalla().panel()).toMatchObject({ tipo: 'detalle', clave: movimiento.clave });
  });

  it('al importar muestra los movimientos del mes', async () => {
    await crear();
    pantalla().importar();
    await pantalla().guardarImportacion([{} as never, {} as never]);

    expect(pantalla().vista()).toBe('mes');
    expect(pantalla().avisoBreve()).toBe('2 movimientos importados');
  });

  it('si se guardó pero la lista no se actualiza, lo dice sin dar el guardado por perdido', async () => {
    await crear();
    pantalla().registrar([1]);
    novedades.listarNovedadesPeriodo.mockRejectedValueOnce(new Error('red'));
    await pantalla().guardar(formulario());

    expect(pantalla().errorCarga()).toContain('Se guardó');
  });
});
