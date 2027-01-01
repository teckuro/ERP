import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { EmpresaActivaService } from '../../../../core/services/empresa-activa.service';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { LecturaEnTurno } from '../../../../core/services/lectura-en-turno';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { EmpresasService } from '../../../empresas/services/empresas.service';
import { HaberesDescuentosService } from '../../../haberes-descuentos/services/haberes-descuentos.service';
import { LreExportService } from '../../../lre/services/lre-export.service';
import { crearNominaResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { PreviredExportService } from '../../../previred/services/previred-export.service';
import type { TipoDeclaracion } from '../../models/declaracion-vista.model';
import {
  crearCargaPrevired,
  crearFilaPrevired,
  crearLibro,
  ID_LIQUIDACION,
} from '../../testing/declaraciones.fixtures';
import { DeclaracionesContainer } from './declaraciones-container';

const nomina = (id: string, periodo: string, estado = 'liquidada') =>
  crearNominaResumen({
    id,
    periodo,
    estado: estado as 'liquidada',
    totalTrabajadores: 2,
    evidenciaCalculo: { idCalculoPeriodo: 1, versionCalculo: 1, calculoVigente: true },
  });
const SIN_ENVIO = { registro: null, archivo: null, envio: null, tablaDesplegada: true };
const COMUNA = { codigo: '1106', campo: 'Comuna', motivo: 'La empresa no tiene comuna.' };

describe('DeclaracionesContainer', () => {
  let fixture: ComponentFixture<DeclaracionesContainer>;
  let parametros: BehaviorSubject<Record<string, string>>;
  const previred = {
    construirBorradorDesdeNomina: vi.fn(),
    obtenerExportaciones: vi.fn(),
    registrarDescarga: vi.fn(),
    registrarEnvio: vi.fn(),
  };
  const libro = { ...previred, obtenerRutEmpleador: vi.fn() };
  for (const clave of Object.keys(previred) as (keyof typeof previred)[]) libro[clave] = vi.fn();
  const nominas = { listarResumenes: vi.fn() };
  const empresas = { cambiarComuna: vi.fn() };
  const conceptos = { listarCatalogoLre: vi.fn(), asignarCodigoLre: vi.fn() };
  const navigate = vi.fn();
  const descargas: string[] = [];

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    descargas.length = 0;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      descargas.push(this.download);
    });
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    parametros = new BehaviorSubject<Record<string, string>>({});
    nominas.listarResumenes.mockResolvedValue([nomina('oct', '2026-10'), nomina('nov', '2026-11')]);
    previred.construirBorradorDesdeNomina.mockResolvedValue(crearCargaPrevired());
    previred.obtenerExportaciones.mockResolvedValue(SIN_ENVIO);
    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro());
    libro.obtenerExportaciones.mockResolvedValue(SIN_ENVIO);
    libro.obtenerRutEmpleador.mockResolvedValue('76000000-0');
    conceptos.listarCatalogoLre.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  async function crear(opciones: { tipo?: TipoDeclaracion; soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [DeclaracionesContainer],
      providers: [
        LecturaEnTurno,
        provideErpPermisosStub(opciones),
        { provide: PreviredExportService, useValue: previred },
        { provide: LreExportService, useValue: libro },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: EmpresasService, useValue: empresas },
        { provide: HaberesDescuentosService, useValue: conceptos },
        {
          provide: EmpleadosService,
          useValue: { listar: vi.fn().mockRejectedValue(new Error('sin red')) },
        },
        {
          provide: EmpresaActivaService,
          useValue: { asegurarCargada: vi.fn().mockResolvedValue({ idEmpresa: 7 }) },
        },
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-11');
    fixture = TestBed.createComponent(DeclaracionesContainer);
    fixture.componentRef.setInput('tipo', opciones.tipo ?? 'lre');
    await estable();
    return fixture.componentInstance;
  }

  /** Sin zone.js, `whenStable` no espera las promesas de los servicios simulados. */
  async function estable() {
    fixture.detectChanges();
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  }

  const texto = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ');
  const cabecera = () => TestBed.inject(ShellPageContextService);
  async function seguir(etiqueta: string) {
    const accion = cabecera().aviso()?.accion;
    expect(accion?.label).toBe(etiqueta);
    accion!.ejecutar();
    await estable();
  }

  it('carga las dos declaraciones del mes y cambiar de pestaña no las vuelve a pedir', async () => {
    await crear();
    expect(cabecera().mes()?.etiqueta).toBe('Noviembre 2026');
    expect(texto()).toContain('Líquido');
    parametros.next({ pestana: 'previred' });
    fixture.componentRef.setInput('tipo', 'previred');
    await estable();
    expect(texto()).toContain('Renta imponible');
    expect(libro.construirBorradorDesdeNomina).toHaveBeenCalledOnce();
    expect(previred.construirBorradorDesdeNomina).toHaveBeenCalledOnce();
  });

  it('si falla una, la otra se puede usar', async () => {
    previred.construirBorradorDesdeNomina.mockRejectedValue(new TypeError('Failed to fetch'));
    const pantalla = await crear();
    expect(pantalla.errorCarga()).toBe('');
    fixture.componentRef.setInput('tipo', 'previred');
    await estable();
    expect(pantalla.errorCarga()).toContain('No hay conexión');
    expect(cabecera().aviso()).toBeUndefined();
  });

  it('corrige la comuna y sigue con lo que falta hasta terminar', async () => {
    libro.construirBorradorDesdeNomina.mockResolvedValue(
      crearLibro({ pendientes: [COMUNA], sinCodigo: true }),
    );
    const pantalla = await crear();
    pantalla.ver(pantalla.filas()[0]);
    await estable();
    expect(conceptos.listarCatalogoLre).toHaveBeenCalledOnce();

    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro({ sinCodigo: true }));
    await pantalla.guardarCorreccion({ tipo: 'comuna', comuna: 'Curicó' });
    expect(empresas.cambiarComuna).toHaveBeenCalledWith(7, 'Curicó');
    expect(pantalla.filaAbierta()?.nombre).toBe('Ana Prueba');
    expect(pantalla.avisoBreve()).toBe('Guardado. 1 persona por corregir');

    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro());
    await pantalla.guardarCorreccion({ tipo: 'codigo', idConcepto: 20, idCatalogoLre: 3 });
    expect(conceptos.asignarCodigoLre).toHaveBeenCalledWith(20, 3);
    expect(pantalla.panel()).toBeNull();
    expect(pantalla.avisoBreve()).toBe('Todo corregido');
  });

  it('si no se puede guardar, el panel sigue abierto con un mensaje claro', async () => {
    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro({ pendientes: [COMUNA] }));
    empresas.cambiarComuna.mockRejectedValue({ code: '42501', message: 'row-level security' });
    const pantalla = await crear();
    await seguir('Agregar la comuna');
    await pantalla.guardarCorreccion({ tipo: 'comuna', comuna: 'Curicó' });
    expect(pantalla.filaAbierta()).not.toBeNull();
    expect(pantalla.errorPanel()).toBeTruthy();
    expect(pantalla.errorPanel()).not.toContain('row-level');
  });

  it('descarga el libro con el RUT en el nombre y después pide registrar el envío', async () => {
    const pantalla = await crear();
    libro.obtenerExportaciones.mockResolvedValue({ ...SIN_ENVIO, archivo: {} });
    await seguir('Descargar archivo');
    expect(descargas).toEqual(['76000000-0_202611.csv']);
    expect(libro.registrarDescarga).toHaveBeenCalledWith(expect.anything(), 'formato_oficial_dt');

    await seguir('Registrar envío');
    const envio = { folio: '123', fecha: '2026-12-10' };
    libro.obtenerExportaciones.mockResolvedValue({ ...SIN_ENVIO, archivo: {}, envio });
    const cambios = TestBed.inject(CambiosMesService);
    const antes = cambios.version();
    await pantalla.registrarEnvio(envio);
    // El avance del mes vuelve a contar.
    expect(cambios.version()).toBe(antes + 1);
    await estable();
    expect(libro.registrarEnvio).toHaveBeenCalledWith(expect.anything(), envio);
    expect(pantalla.panel()).toBeNull();
    expect(cabecera().aviso()?.titulo).toBe('Libro de remuneraciones enviado');
    expect(pantalla.notas().lre).toBe('enviado');
  });

  it('si la descarga no se pudo anotar, el archivo igual se entrega y se avisa', async () => {
    previred.registrarDescarga.mockRejectedValue({ code: '42501', message: 'denied' });
    const pantalla = await crear({ tipo: 'previred' });
    await seguir('Descargar archivo');
    expect(descargas).toHaveLength(1);
    expect(pantalla.errorAccion()).toContain('no quedó anotado');
  });

  it('con avisos por revisar en Previred pregunta antes de descargar', async () => {
    previred.construirBorradorDesdeNomina.mockResolvedValue(
      crearCargaPrevired([
        crearFilaPrevired({
          advertencias: [{ nivel: 'revision', mensaje: 'Revise el movimiento.' }],
        }),
      ]),
    );
    const pantalla = await crear({ tipo: 'previred' });
    await seguir('Descargar archivo');
    expect(descargas).toEqual([]);
    expect(pantalla.confirmarRevision()).toBe(true);
    await pantalla.descargarArchivo(true);
    expect(descargas).toHaveLength(1);
    expect(previred.obtenerExportaciones).toHaveBeenLastCalledWith(ID_LIQUIDACION);
  });

  it('con avisos en el Libro pregunta antes de descargar y habla de Mi DT', async () => {
    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro({ avisos: ['Revise.'] }));
    const pantalla = await crear();
    await seguir('Descargar archivo');
    expect(descargas).toEqual([]);
    expect(pantalla.confirmarRevision()).toBe(true);
    expect(pantalla.textoRevision()).toContain('Mi DT');
    await pantalla.descargarArchivo(true);
    expect(descargas).toHaveLength(1);
  });

  it('sin la caja del mes no descarga el libro ni la planilla y lleva a Parámetros', async () => {
    const pendiente = { codigo: '1110', campo: 'Caja de compensación', motivo: 'Falta la caja.' };
    libro.construirBorradorDesdeNomina.mockResolvedValue(crearLibro({ pendientes: [pendiente] }));
    const carga = crearCargaPrevired();
    carga.archivo105!.listoParaEnvio105 = false;
    carga.archivo105!.advertencias = [
      { nivel: 'bloqueo', mensaje: 'Falta la caja.', parametros: true },
    ];
    previred.construirBorradorDesdeNomina.mockResolvedValue(carga);
    const pantalla = await crear();
    for (const tipo of ['lre', 'previred'] as const) {
      navigate.mockClear();
      fixture.componentRef.setInput('tipo', tipo);
      await estable();
      await pantalla.descargarArchivo(true);
      expect(descargas).toEqual([]);
      expect(pantalla.errorAccion()).toContain('caja de compensación');
      await seguir('Indicar la caja');
      expect(navigate).toHaveBeenCalledWith(['/parametros'], {
        queryParams: { pestana: 'empresa', periodo: '2026-11' },
      });
    }
  });

  it('lleva a la ficha con la vuelta a esta declaración', async () => {
    const pantalla = await crear();
    pantalla.completarFicha(pantalla.filas()[0], 'laboral');
    expect(navigate).toHaveBeenCalledWith(['/empleados', '1'], {
      queryParams: { desdeNomina: 'nov', declaracion: 'lre', seccion: 'laboral' },
    });
  });

  it('la flecha va al mes anterior sin dejar la pestaña', async () => {
    await crear({ tipo: 'previred' });
    cabecera().mes()?.anterior?.();
    expect(navigate).toHaveBeenCalledWith(['/remuneraciones/declaraciones'], {
      queryParams: { pestana: 'previred', periodo: '2026-10' },
      replaceUrl: true,
    });
    parametros.next({ pestana: 'previred', periodo: '2026-10' });
    await estable();
    expect(cabecera().mes()?.etiqueta).toBe('Octubre 2026');
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-10');
    expect(previred.construirBorradorDesdeNomina).toHaveBeenCalledTimes(2);
    expect(previred.construirBorradorDesdeNomina).toHaveBeenLastCalledWith('oct');
  });

  it('con solo consulta se puede descargar, pero no corregir ni registrar el envío', async () => {
    libro.obtenerExportaciones.mockResolvedValue({ ...SIN_ENVIO, archivo: {} });
    const pantalla = await crear({ soloConsulta: true });
    expect(cabecera().aviso()?.accion).toBeUndefined();
    expect(pantalla.puedeCorregir()).toEqual({ comuna: false, codigo: false, ficha: false });
    expect(
      cabecera()
        .iconos()
        ?.map((icono) => icono.id),
    ).toEqual(['archivo', 'detalle']);
  });

  it('avisa del pago extraordinario del mes sin sumarlo, y pregunta antes de descargar', async () => {
    const extra = { ...nomina('extra', '2026-11'), naturaleza: 'pago_extraordinario' as const };
    nominas.listarResumenes.mockResolvedValue([extra, nomina('nov', '2026-11')]);
    const pantalla = await crear();
    expect(libro.construirBorradorDesdeNomina).toHaveBeenCalledExactlyOnceWith('nov');
    const aviso = 'Este mes tiene un pago extraordinario y el archivo no lo incluye. Agréguelo en ';
    expect(pantalla.avisos()).toEqual([`${aviso}Mi DT.`]);
    expect(texto()).toContain(aviso);

    await pantalla.descargarArchivo();
    await estable();
    expect(descargas).toEqual([]);
    expect(pantalla.confirmarRevision()).toBe(true);
    expect(pantalla.textoRevision()).toBe(`${aviso}Mi DT.`);

    fixture.componentRef.setInput('tipo', 'previred');
    expect(pantalla.avisos()).toEqual([`${aviso}Previred.`]);
  });

  it('un pago extraordinario de otro mes no genera aviso', async () => {
    const extra = { ...nomina('extra', '2026-10'), naturaleza: 'pago_extraordinario' as const };
    nominas.listarResumenes.mockResolvedValue([extra, nomina('nov', '2026-11')]);
    expect((await crear()).avisos()).toEqual([]);
  });

  it('en la nómina del pago extraordinario avisa que repite el sueldo', async () => {
    const extra = { ...nomina('extra', '2026-11'), naturaleza: 'pago_extraordinario' as const };
    nominas.listarResumenes.mockResolvedValue([nomina('nov', '2026-11'), extra]);
    parametros.next({ nominaPeriodoId: 'extra', periodo: '2026-11' });
    expect((await crear()).avisos()[0]).toContain('repite el sueldo del mes');
  });

  it('un mes sin nómina lo dice en vez de declarar otro mes', async () => {
    parametros.next({ periodo: '2026-12' });
    const pantalla = await crear();
    expect(cabecera().mes()?.etiqueta).toBe('Diciembre 2026');
    expect(pantalla.vacio()).toMatchObject({ boton: 'Ver noviembre 2026', mes: '2026-11' });
    expect(libro.construirBorradorDesdeNomina).not.toHaveBeenCalled();
  });

  it('sin liquidaciones explica qué falta; una nómina reabierta todavía no se declara', async () => {
    nominas.listarResumenes.mockResolvedValue([nomina('nov', '2026-11', 'reabierta')]);
    const pantalla = await crear();
    expect(pantalla.vacio()?.titulo).toBe('Todavía no hay liquidaciones de noviembre 2026');
    expect(libro.construirBorradorDesdeNomina).not.toHaveBeenCalled();
  });
});
