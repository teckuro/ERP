import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ErpPermisosRemuneracionesService } from '../../../../../core/auth/erp-permisos-remuneraciones.service';
import { PeriodoActivoService } from '../../../../../core/services/periodo-activo.service';
import { crearNominaResumen } from '../../../models/nomina-periodo.models';
import { NominaMensualCapabilitiesService } from '../../../services/nomina-mensual-capabilities.service';
import { NominaPeriodoService } from '../../../services/nomina-periodo.service';
import { NominaMensualV2SesionService } from '../../services/nomina-mensual-v2-sesion.service';
import { NominaMensualV2TrazabilidadService } from '../../services/nomina-mensual-v2-trazabilidad.service';
import { NominaParametrosBaseAccesoService } from '../../services/nomina-parametros-base-acceso.service';
import { NominaParametrosBaseService } from '../../services/nomina-parametros-base.service';
import { NominaMensualV2Container } from './nomina-mensual-v2-container';

const nomina = (id: string, periodo: string) => ({
  ...crearNominaResumen({ id, periodo, estado: 'cerrada' }),
  segmentos: [],
  movimientos: [],
  incidencias: [],
  trabajadorIds: [],
});

const sesion = (paso: string) => ({
  pasoInicial: 'dotacion',
  parametrosPreparados: true,
  estadoBase: {
    estado: 'guardado',
    idCalculoPeriodoBase: 7,
    fechaBaseGuardada: null,
    comparacion: null,
  },
  origenBase: 'recienGuardada',
  idCalculoPeriodoBase: 7,
  contextoTrazabilidad: null,
  pasoSegunEstado: paso,
});

describe('NominaMensualV2Container: abrir una nómina', () => {
  const servicio = {
    obtenerNomina: vi.fn(),
    obtenerResumenMovimientos: vi.fn(),
    registrarParametrosConfirmados: vi.fn(),
    registrarPasoVisitado: vi.fn(),
    registrarPasoCompletado: vi.fn(),
    listarEventosAuditoria: vi.fn(),
  };
  const resolverEstadoSesion = vi.fn();
  const recomputar = vi.fn();
  const listarCambiosDesdeCalculo = vi.fn();
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    params = new BehaviorSubject(convertToParamMap({ nominaPeriodoId: 'may' }));
    servicio.obtenerNomina.mockImplementation((id: string) =>
      Promise.resolve(nomina(id, id === 'may' ? '2026-05' : '2026-04')),
    );
    servicio.obtenerResumenMovimientos.mockResolvedValue({ totalPendientes: 0 });
    servicio.listarEventosAuditoria.mockResolvedValue([]);
    resolverEstadoSesion.mockResolvedValue(sesion('closure'));
    listarCambiosDesdeCalculo.mockResolvedValue([]);
    recomputar.mockResolvedValue({ eventos: [], auditoriaPorPaso: {} });
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn().mockResolvedValue(true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: params.value, queryParamMap: convertToParamMap({}) },
            paramMap: params,
            queryParamMap: new BehaviorSubject(convertToParamMap({})),
          },
        },
        { provide: NominaPeriodoService, useValue: servicio },
        { provide: NominaMensualV2SesionService, useValue: { resolverEstadoSesion } },
        {
          provide: NominaMensualV2TrazabilidadService,
          useValue: {
            recomputar,
            crearEventoLocal: vi.fn().mockReturnValue({ periodo: '2026-05' }),
          },
        },
        { provide: NominaParametrosBaseService, useValue: { listarCambiosDesdeCalculo } },
        {
          provide: NominaParametrosBaseAccesoService,
          useValue: {
            resolverAccionShellParametros: () => ({
              visible: false,
              deshabilitada: true,
              etiqueta: '',
            }),
          },
        },
        {
          provide: NominaMensualCapabilitiesService,
          useValue: { puedeRectificarNomina: () => false, puedeAccionesAdminNomina: () => false },
        },
        {
          provide: ErpPermisosRemuneracionesService,
          useValue: { puedeEscribirNomina: () => true },
        },
      ],
    });
    TestBed.overrideComponent(NominaMensualV2Container, { set: { template: '', imports: [] } });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-07');
  });

  async function abrir(): Promise<NominaMensualV2Container> {
    const fixture = TestBed.createComponent(NominaMensualV2Container);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.pasoListoParaMontar()).toBe(true));
    return fixture.componentInstance;
  }

  it('lee la nómina y su sesión una sola vez, y recién entonces monta el paso', async () => {
    const fixture = TestBed.createComponent(NominaMensualV2Container);
    const pantalla = fixture.componentInstance;
    fixture.detectChanges();
    expect(pantalla.pasoListoParaMontar()).toBe(false);

    await vi.waitFor(() => expect(pantalla.pasoListoParaMontar()).toBe(true));

    expect(servicio.obtenerNomina).toHaveBeenCalledTimes(1);
    expect(resolverEstadoSesion).toHaveBeenCalledTimes(1);
    expect(resolverEstadoSesion).toHaveBeenCalledWith(
      '2026-05',
      expect.objectContaining({ id: 'may' }),
    );
    expect(pantalla.currentStep()).toBe('closure');
    expect(pantalla.orquestador.estadoParametrosBase()?.idCalculoPeriodoBase).toBe(7);
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-05');
  });

  it('si la sesión falla, avisa y deja seguir desde Parámetros', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resolverEstadoSesion.mockRejectedValue(new Error('57014'));
    const fixture = TestBed.createComponent(NominaMensualV2Container);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.pasoListoParaMontar()).toBe(true));

    expect(fixture.componentInstance.rehidratacionError()).toContain('No fue posible reanudar');
    expect(fixture.componentInstance.currentStep()).toBe('parameters');
    expect(fixture.componentInstance.pasoListoParaMontar()).toBe(true);
  });

  it('al pasar a otra nómina resuelve la nueva y descarta la respuesta tardía', async () => {
    let responderMayo: (valor: unknown) => void = () => undefined;
    resolverEstadoSesion.mockImplementation((periodo: string) =>
      periodo === '2026-05'
        ? new Promise((resolver) => (responderMayo = resolver))
        : Promise.resolve(sesion('calculation')),
    );
    const fixture = TestBed.createComponent(NominaMensualV2Container);
    fixture.detectChanges();
    await vi.waitFor(() => expect(resolverEstadoSesion).toHaveBeenCalledTimes(1));
    params.next(convertToParamMap({ nominaPeriodoId: 'abr' }));
    await vi.waitFor(() => expect(fixture.componentInstance.pasoListoParaMontar()).toBe(true));
    responderMayo(sesion('closure'));
    await fixture.whenStable();

    expect(resolverEstadoSesion).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.currentStep()).toBe('calculation');
  });

  it('pide los registros de los pasos al abrir el panel, no antes', async () => {
    const fixture = TestBed.createComponent(NominaMensualV2Container);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.pasoListoParaMontar()).toBe(true));
    expect(recomputar).not.toHaveBeenCalled();

    fixture.componentInstance.abrirPanel('pasos');
    await vi.waitFor(() => expect(fixture.componentInstance.auditoria()).toEqual([]));

    expect(recomputar).toHaveBeenCalledTimes(1);
  });

  describe('parámetros que cambian después del cálculo', () => {
    const gratificacion = {
      grupo: 'parametros_generales',
      clave: 'gratificacion',
      etiqueta: 'Gratificacion',
      valorBase: 'true',
      valorActual: 'false',
      severidad: 'critica',
    };
    const calculada = (idCalculoPeriodo: number, estado = 'calculada') => ({
      ...nomina('may', '2026-05'),
      estado,
      evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo },
    });

    it('avisa que hay que recalcular, y deja de avisar con el cálculo nuevo', async () => {
      servicio.obtenerNomina.mockResolvedValue(calculada(50));
      listarCambiosDesdeCalculo.mockResolvedValue([gratificacion]);
      const pantalla = await abrir();

      await vi.waitFor(() => expect(pantalla.avisoRecalcular()).toContain('Gratificación legal'));
      expect(pantalla.avisoRecalcular()).toContain('Vuelva al paso Cálculo');
      expect(listarCambiosDesdeCalculo).toHaveBeenCalledWith('2026-05', 50);

      servicio.obtenerNomina.mockResolvedValue(calculada(51));
      listarCambiosDesdeCalculo.mockResolvedValue([]);
      await pantalla.manejarNominaCabeceraCambiada();
      expect(pantalla.motivoRecalcular()).toBeNull();
    });

    it('con las liquidaciones emitidas ya no compara', async () => {
      servicio.obtenerNomina.mockResolvedValue(calculada(50, 'liquidada'));
      await abrir();
      expect(listarCambiosDesdeCalculo).not.toHaveBeenCalled();
    });

    it('si la comparación falla, la nómina se abre igual y sin aviso', async () => {
      const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      servicio.obtenerNomina.mockResolvedValue(calculada(50));
      listarCambiosDesdeCalculo.mockRejectedValue(new Error('57014'));
      const pantalla = await abrir();
      await vi.waitFor(() => expect(aviso).toHaveBeenCalled());
      expect(pantalla.motivoRecalcular()).toBeNull();
    });
  });

  it('al confirmar los parámetros guarda el avance y sigue a Dotación', async () => {
    resolverEstadoSesion.mockResolvedValue(sesion('parameters'));
    servicio.obtenerNomina.mockResolvedValue({ ...nomina('may', '2026-05'), estado: 'borrador' });
    const pantalla = await abrir();
    servicio.obtenerNomina.mockResolvedValue({
      ...nomina('may', '2026-05'),
      estado: 'dotacion_generada',
    });

    pantalla.manejarAvanceDesdeParametros('dotacion');
    await vi.waitFor(() => expect(pantalla.currentStep()).toBe('dotacion'));

    expect(servicio.registrarParametrosConfirmados).toHaveBeenCalledWith('may');
    expect(pantalla.nominaCargada()?.estado).toBe('dotacion_generada');
  });

  it('si no se pudo guardar el avance, lo dice y se queda en Parámetros', async () => {
    resolverEstadoSesion.mockResolvedValue(sesion('parameters'));
    servicio.obtenerNomina.mockResolvedValue({ ...nomina('may', '2026-05'), estado: 'borrador' });
    servicio.registrarParametrosConfirmados.mockRejectedValue(new Error('sin red'));
    const pantalla = await abrir();

    pantalla.manejarAvanceDesdeParametros('dotacion');
    await vi.waitFor(() => expect(pantalla.orquestador.ayudaAvance()).not.toBeNull());

    expect(pantalla.currentStep()).toBe('parameters');
    expect(servicio.registrarPasoCompletado).not.toHaveBeenCalled();
  });
});
