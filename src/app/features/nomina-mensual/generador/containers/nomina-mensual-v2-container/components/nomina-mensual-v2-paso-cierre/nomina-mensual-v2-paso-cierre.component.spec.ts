import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, beforeEach, vi } from 'vitest';

import type {
  EstadoNomina,
  NominaPeriodo,
  ResumenValidacionNomina,
} from '../../../../../models/nomina-periodo.models';
import { crearNomina } from '../../../../../models/nomina-periodo.models';
import { NominaCalculoVerificacionRepository } from '../../../../../data-access/nomina-calculo-verificacion.repository';
import { NominaPeriodoService } from '../../../../../services/nomina-periodo.service';
import { NominaMensualCapabilitiesService } from '../../../../../services/nomina-mensual-capabilities.service';
import { provideErpPermisosStub } from '../../../../../../../core/auth/testing/erp-permisos.stub';
import { NominaMensualV2PasoCierreComponent } from './nomina-mensual-v2-paso-cierre.component';
import type { NominaLiquidacionResumen } from '../../../../../models/nomina-consolidacion.models';

function liquidacionMock(): NominaLiquidacionResumen {
  return {
    idLiquidacionPeriodo: 1,
    nominaPeriodoId: 'np-1',
    periodo: '2026-06',
    version: 1,
    estado: 'generada',
    activo: true,
    idLiquidacionReemplazada: null,
    fechaGeneracion: '2026-06-01T00:00:00Z',
    totalTrabajadores: 2,
    totalHaberes: 100,
    totalDescuentos: 10,
    totalLiquido: 90,
    createdAt: '2026-06-01T00:00:00Z',
  };
}

function nominaMock(parcial: Partial<NominaPeriodo> = {}): NominaPeriodo {
  return crearNomina({
    id: 'np-1',
    periodo: '2026-06',
    empresaId: '7',
    empresaNombre: 'Demo',
    tipo: 'mensual',
    estado: 'cerrada',
    segmentos: [],
    movimientos: [],
    incidencias: [],
    trabajadorIds: [],
    totalHaberes: 0,
    totalDescuentos: 0,
    totalLiquido: 0,
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
    ...parcial,
  });
}

function resumenMock(parcial: Partial<ResumenValidacionNomina> = {}): ResumenValidacionNomina {
  return {
    totalTrabajadores: 2,
    listosParaCalculo: 2,
    conIncidenciasCriticas: 0,
    conAdvertencias: 0,
    conMovimientosEspeciales: 0,
    puedeCalcular: true,
    puedeValidar: true,
    puedeCerrar: true,
    calculoVigente: true,
    incidenciasCriticas: [],
    advertencias: [],
    ...parcial,
  };
}

const verificaciones = {
  obtenerUltima: vi.fn(),
  listarIdentidades: vi.fn(),
  listarLiquidosNegativos: vi.fn(),
};
const verificacionDistinta = (idCalculoPeriodo: number) => ({
  nominaPeriodoId: 'np-1',
  idCalculoPeriodo,
  coincide: false,
  trabajadoresComparados: 2,
  trabajadoresConDiferencia: 1,
  verificadoAt: '2026-06-02T00:00:00Z',
  diferencias: [{ idPersona: 5, campo: 'liquidoAPago', guardado: 1000, servidor: 1200 }],
});

function configurarTestBed(
  servicio?: Partial<Record<string, ReturnType<typeof vi.fn>>>,
  capabilities?: Partial<Record<string, () => boolean>>,
): void {
  TestBed.resetTestingModule();
  verificaciones.obtenerUltima.mockReset().mockResolvedValue(null);
  verificaciones.listarIdentidades.mockReset().mockResolvedValue([]);
  verificaciones.listarLiquidosNegativos.mockReset().mockResolvedValue([]);
  TestBed.configureTestingModule({
    providers: [
      { provide: NominaCalculoVerificacionRepository, useValue: verificaciones },
      provideErpPermisosStub(),
      { provide: Router, useValue: { navigate: vi.fn().mockResolvedValue(true) } },
      {
        provide: NominaPeriodoService,
        useValue: {
          obtenerNomina: vi.fn().mockResolvedValue(null),
          obtenerResumenValidacionNomina: vi.fn().mockResolvedValue(null),
          cerrarNomina: vi.fn().mockResolvedValue(undefined),
          reabrirNomina: vi.fn().mockResolvedValue(undefined),
          ...servicio,
        },
      },
      {
        provide: NominaMensualCapabilitiesService,
        useValue: {
          puedeAccionesAdminNomina: () => true,
          puedeCerrarNomina: () => true,
          puedeValidarNomina: () => true,
          puedeConsolidarNomina: () => true,
          puedeAprobarNomina: () => true,
          puedeGenerarLiquidaciones: () => true,
          ...capabilities,
        },
      },
    ],
  });
}

describe('NominaMensualV2PasoCierreComponent (CIE-ENUM-01)', () => {
  beforeEach(() => {
    configurarTestBed();
  });

  it('verLiquidacionesCompletas navega con nominaPeriodoId aunque falte idCalculoPeriodo', () => {
    configurarTestBed();
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;
    const router = TestBed.inject(Router);

    cmp.nomina.set(
      nominaMock({
        estado: 'aprobada',
        periodo: '2026-06',
        evidenciaCalculo: { versionCalculo: 1, calculoVigente: true },
      }),
    );
    cmp.liquidaciones.set([liquidacionMock()]);
    cmp.verLiquidacionesCompletas();

    expect(router.navigate).toHaveBeenCalledWith(['/remuneraciones/liquidaciones'], {
      queryParams: {
        nominaPeriodoId: 'np-1',
        periodo: '2026-06',
      },
    });
  });

  it('verLiquidacionesCompletas incluye idCalculoPeriodo cuando existe', () => {
    configurarTestBed();
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;
    const router = TestBed.inject(Router);

    cmp.nomina.set(
      nominaMock({
        estado: 'aprobada',
        periodo: '2026-06',
        evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 42 },
      }),
    );
    cmp.verLiquidacionesCompletas();

    expect(router.navigate).toHaveBeenCalledWith(['/remuneraciones/liquidaciones'], {
      queryParams: {
        nominaPeriodoId: 'np-1',
        periodo: '2026-06',
        idCalculoPeriodo: 42,
      },
    });
  });

  describe('acción de la cabecera', () => {
    async function crear(
      estado: EstadoNomina,
      resumen: Partial<ResumenValidacionNomina> = {},
      opciones: {
        servicio?: Record<string, ReturnType<typeof vi.fn>>;
        capabilities?: Parameters<typeof configurarTestBed>[1];
        liquidaciones?: NominaLiquidacionResumen[];
      } = {},
    ) {
      const servicio: Record<string, ReturnType<typeof vi.fn>> = {
        obtenerNomina: vi.fn().mockResolvedValue(
          nominaMock({
            estado,
            trabajadorIds: ['t1', 't2'],
            evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 10 },
          }),
        ),
        obtenerResumenValidacionNomina: vi.fn().mockResolvedValue(resumenMock(resumen)),
        listarConsolidacionesPendientes: vi.fn().mockResolvedValue([]),
        listarLiquidacionesNomina: vi.fn().mockResolvedValue(opciones.liquidaciones ?? []),
        ...opciones.servicio,
      };
      configurarTestBed(servicio, opciones.capabilities);
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
      fixture.detectChanges();
      const cmp = fixture.componentInstance;
      await vi.waitFor(() => {
        expect(cmp.resumen()).not.toBeNull();
        expect(cmp.cargando()).toBe(false);
      });
      fixture.detectChanges();
      return { fixture, cmp, servicio };
    }

    it.each<EstadoNomina>(['calculada', 'validada', 'aprobada', 'liquidada'])(
      'en estado %s la única acción es cerrar',
      async (estado) => {
        const { cmp } = await crear(
          estado,
          { puedeValidar: estado === 'calculada' },
          estado === 'liquidada' ? { liquidaciones: [liquidacionMock()] } : {},
        );
        expect(cmp.accionPropia()).toMatchObject({ etiqueta: 'Cerrar nómina', bloqueada: null });
      },
    );

    it('primero pide resolver las incidencias pendientes', async () => {
      const { cmp } = await crear('calculada', {
        conIncidenciasCriticas: 1,
        advertenciasPendientes: 1,
        puedeValidar: false,
      });
      expect(cmp.accionPropia()?.etiqueta).toBe('Resolver 2 observaciones');
    });

    it('M6: con un líquido negativo no deja cerrar y dice por qué', async () => {
      const { cmp } = await crear('calculada');
      verificaciones.listarLiquidosNegativos.mockResolvedValue(['Ana Rojas']);
      cmp.recargar();
      await vi.waitFor(() =>
        expect(cmp.accionPropia()?.bloqueada).toBe(
          'Falta un requisito: líquidos sin montos negativos.',
        ),
      );
      expect(verificaciones.listarLiquidosNegativos).toHaveBeenCalledWith(10);
      cmp.solicitarCierre();
      expect(cmp.confirmarCierreVisible()).toBe(false);
    });

    it('si falta un permiso del camino no parte: lo dice en el botón', async () => {
      const { cmp } = await crear(
        'calculada',
        {},
        { capabilities: { puedeGenerarLiquidaciones: () => false } },
      );
      expect(cmp.accionPropia()?.bloqueada).toBe('Su perfil no puede generar liquidaciones.');
      cmp.solicitarCierre();
      expect(cmp.confirmarCierreVisible()).toBe(false);
    });

    it('sin permiso para cerrar ofrece aprobar y generar, y después se detiene', async () => {
      const capabilities = { puedeCerrarNomina: () => false };
      const { cmp } = await crear('calculada', {}, { capabilities });
      expect(cmp.accionPropia()).toMatchObject({
        etiqueta: 'Aprobar y generar liquidaciones',
        bloqueada: null,
      });

      const { cmp: otra } = await crear(
        'liquidada',
        {},
        { capabilities, liquidaciones: [liquidacionMock()] },
      );
      expect(otra.accionPropia()?.etiqueta).toBe('Cerrar nómina');
      expect(otra.accionPropia()?.bloqueada).toMatch(/administración/);
    });

    it('una sola confirmación cierra con el cálculo que se mostró y avisa a la cabecera', async () => {
      const completarCierre = vi.fn().mockResolvedValue(undefined);
      const { cmp, fixture } = await crear('calculada', {}, { servicio: { completarCierre } });
      const cambios = vi.fn();
      cmp.nominaCabeceraCambiada.subscribe(cambios);

      cmp.accionPropia()!.ejecutar();
      fixture.detectChanges();
      const texto = (fixture.nativeElement as HTMLElement).textContent;
      expect(texto).toContain('Se generan las liquidaciones de todas las personas.');
      expect(completarCierre).not.toHaveBeenCalled();

      cmp.motivoCierre.set(' Fin de mes ');
      await cmp.completarCierre();

      expect(completarCierre).toHaveBeenCalledWith(
        'np-1',
        expect.objectContaining({
          destino: 'cerrada',
          idCalculoConfirmado: 10,
          motivo: 'Fin de mes',
        }),
      );
      expect(cambios).toHaveBeenCalledWith({
        registrarPasoCompletado: 'closure',
        trazabilidad: { tipo: 'cierre', motivo: 'Fin de mes' },
      });
      expect(cmp.mensaje()).toBe('Nómina cerrada.');
    });

    it('si falla a la mitad, dice qué falló, cómo quedó y permite seguir', async () => {
      const completarCierre = vi.fn(
        async (_id: string, o: { alIniciarEtapa: (e: string) => void }) => {
          o.alIniciarEtapa('liquidaciones');
          throw { code: '42501' };
        },
      );
      const { cmp, servicio } = await crear('calculada', {}, { servicio: { completarCierre } });
      servicio['obtenerNomina'].mockResolvedValue(
        nominaMock({
          estado: 'aprobada',
          trabajadorIds: ['t1', 't2'],
          evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 10 },
        }),
      );

      await cmp.completarCierre();

      expect(cmp.error()).toContain('quedó aprobada, sin liquidaciones nuevas');
      expect(cmp.error()).not.toContain('42501');
      expect(cmp.ejecutando()).toBe(false);
      expect(cmp.progreso()).toBeNull();
      expect(cmp.accionPropia()).toMatchObject({ etiqueta: 'Cerrar nómina', bloqueada: null });
    });

    it('si se perdió la respuesta pero quedó cerrada, no informa un error', async () => {
      const completarCierre = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
      const { cmp, servicio } = await crear('calculada', {}, { servicio: { completarCierre } });
      servicio['obtenerNomina'].mockResolvedValue(nominaMock({ estado: 'cerrada' }));
      await cmp.completarCierre();
      expect(cmp.error()).toBeNull();
      expect(cmp.mensaje()).toBe('Nómina cerrada.');
    });
  });

  it('calculoNoVigente sólo se activa con versionCalculo>0 y calculoVigente=false', () => {
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    const cmp = fixture.componentInstance;

    cmp.nomina.set(nominaMock({ evidenciaCalculo: undefined }));
    expect(cmp.calculoNoVigente()).toBe(false);

    cmp.nomina.set(nominaMock({ evidenciaCalculo: { versionCalculo: 0, calculoVigente: false } }));
    expect(cmp.calculoNoVigente()).toBe(false);

    cmp.nomina.set(nominaMock({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: true } }));
    expect(cmp.calculoNoVigente()).toBe(false);

    cmp.nomina.set(nominaMock({ evidenciaCalculo: { versionCalculo: 2, calculoVigente: false } }));
    expect(cmp.calculoNoVigente()).toBe(true);
    expect(cmp.versionCalculo()).toBe(2);
  });

  it('abrirReaperturaModal limpia motivo/error y muestra el message-box (QA-FOC-01)', () => {
    configurarTestBed();
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    const cmp = fixture.componentInstance;

    cmp.motivoReapertura.set('texto previo');
    cmp.error.set('error previo');
    cmp.abrirReaperturaModal();

    expect(cmp.mostrarReabrir()).toBe(true);
    expect(cmp.motivoReapertura()).toBe('');
    expect(cmp.error()).toBeNull();
  });

  it('cancelarReapertura cierra el modal y respeta ejecutando', () => {
    configurarTestBed();
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    const cmp = fixture.componentInstance;

    cmp.abrirReaperturaModal();
    cmp.motivoReapertura.set('motivo');
    cmp.cancelarReapertura();
    expect(cmp.mostrarReabrir()).toBe(false);
    expect(cmp.motivoReapertura()).toBe('');

    cmp.abrirReaperturaModal();
    cmp.ejecutando.set(true);
    cmp.cancelarReapertura();
    expect(cmp.mostrarReabrir()).toBe(true);
  });

  it('reabrirNomina exige motivo y refleja error si no hay', async () => {
    configurarTestBed();
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    const cmp = fixture.componentInstance;

    cmp.abrirReaperturaModal();
    cmp.motivoReapertura.set('   ');
    await cmp.reabrirNomina();
    expect(cmp.error()).toContain('motivo');
  });

  describe('avanzar() — comando único (AG-NAV-03)', () => {
    it('retorna ok:false cuando la nómina ya está cerrada', async () => {
      configurarTestBed();
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'cerrada' }));

      const resultado = await cmp.avanzar();

      expect(resultado).toEqual({ ok: false, razon: 'La nómina ya está cerrada.' });
      expect(cmp.confirmarCierreVisible()).toBe(false);
    });

    it('retorna ok:false si falta un requisito', async () => {
      configurarTestBed();
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'borrador', trabajadorIds: [] }));
      cmp.resumen.set({
        totalTrabajadores: 0,
        listosParaCalculo: 0,
        conIncidenciasCriticas: 0,
        conAdvertencias: 0,
        conMovimientosEspeciales: 0,
        puedeCalcular: false,
        puedeValidar: false,
        puedeCerrar: false,
        calculoVigente: false,
        incidenciasCriticas: [],
        advertencias: [],
      });

      const resultado = await cmp.avanzar();

      expect(resultado.ok).toBe(false);
      if (!resultado.ok) {
        expect(resultado.razon).toMatch(/^Falta un requisito: /);
      }
      expect(cmp.confirmarCierreVisible()).toBe(false);
    });

    it('abre el modal de confirmación y retorna hint pendiente cuando todoCumplido', async () => {
      configurarTestBed();
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;

      cmp.nomina.set(
        nominaMock({
          estado: 'liquidada',
          trabajadorIds: ['tr-1', 'tr-2'],
          evidenciaCalculo: {
            versionCalculo: 1,
            calculoVigente: true,
            idCalculoPeriodo: 42,
          },
        }),
      );
      cmp.resumen.set({
        totalTrabajadores: 2,
        listosParaCalculo: 2,
        conIncidenciasCriticas: 0,
        conAdvertencias: 0,
        conMovimientosEspeciales: 0,
        puedeCalcular: true,
        puedeValidar: true,
        puedeCerrar: true,
        calculoVigente: true,
        incidenciasCriticas: [],
        advertencias: [],
      });
      cmp.liquidaciones.set([liquidacionMock()]);

      const resultado = await cmp.avanzar();

      expect(resultado.ok).toBe(false);
      if (!resultado.ok) {
        expect(resultado.razon).toMatch(/confirme el cierre/i);
      }
      expect(cmp.confirmarCierreVisible()).toBe(true);
    });
  });

  describe('puedeContinuar() — validación pura', () => {
    it('retorna ok:false cuando la nómina ya está cerrada', () => {
      configurarTestBed();
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'cerrada' }));
      const r = cmp.puedeContinuar();
      expect(r.ok).toBe(false);
    });

    it('retorna ok:false si falta un requisito (no abre modal)', () => {
      configurarTestBed();
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(nominaMock({ estado: 'borrador', trabajadorIds: [] }));
      cmp.resumen.set({
        totalTrabajadores: 0,
        listosParaCalculo: 0,
        conIncidenciasCriticas: 0,
        conAdvertencias: 0,
        conMovimientosEspeciales: 0,
        puedeCalcular: false,
        puedeValidar: false,
        puedeCerrar: false,
        calculoVigente: false,
        incidenciasCriticas: [],
        advertencias: [],
      });
      const r = cmp.puedeContinuar();
      expect(r.ok).toBe(false);
      expect(cmp.confirmarCierreVisible()).toBe(false);
    });

    it('retorna ok:false sin permiso admin aunque todo esté cumplido', () => {
      configurarTestBed(undefined, { puedeCerrarNomina: () => false });
      const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
      const cmp = fixture.componentInstance;
      cmp.nomina.set(
        nominaMock({
          estado: 'liquidada',
          trabajadorIds: ['tr-1'],
          evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 1 },
        }),
      );
      cmp.resumen.set({
        totalTrabajadores: 1,
        listosParaCalculo: 1,
        conIncidenciasCriticas: 0,
        conAdvertencias: 0,
        conMovimientosEspeciales: 0,
        puedeCalcular: true,
        puedeValidar: true,
        puedeCerrar: true,
        calculoVigente: true,
        incidenciasCriticas: [],
        advertencias: [],
      });
      cmp.liquidaciones.set([liquidacionMock()]);
      const r = cmp.puedeContinuar();
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.razon).toMatch(/administraci/i);
      }
    });
  });
});

describe('Cierre: montos distintos según el servidor', () => {
  async function crear(idVerificado: number, estado: EstadoNomina = 'liquidada') {
    configurarTestBed({
      obtenerNomina: vi.fn().mockResolvedValue(
        nominaMock({
          estado,
          trabajadorIds: ['1', '2'],
          evidenciaCalculo: { versionCalculo: 1, calculoVigente: true, idCalculoPeriodo: 10 },
        }),
      ),
      obtenerResumenValidacionNomina: vi.fn().mockResolvedValue(resumenMock()),
      listarConsolidacionesPendientes: vi.fn().mockResolvedValue([]),
      listarLiquidacionesNomina: vi.fn().mockResolvedValue([liquidacionMock()]),
    });
    verificaciones.obtenerUltima.mockResolvedValue(verificacionDistinta(idVerificado));
    verificaciones.listarIdentidades.mockResolvedValue([
      { idPersona: 5, rut: '11.111.111-1', nombre: 'Ana Prueba' },
    ]);
    const fixture = TestBed.createComponent(NominaMensualV2PasoCierreComponent);
    fixture.componentRef.setInput('nominaPeriodoId', 'np-1');
    return fixture;
  }
  async function esperar(fixture: Awaited<ReturnType<typeof crear>>) {
    fixture.detectChanges();
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
  }

  it('no se da por completo y muestra cuánto cambia a cada persona', async () => {
    const fixture = await crear(10);
    const texto = await esperar(fixture);
    expect(texto).toContain('Requisitos, 7 de 8');
    expect(texto).toContain('El servidor obtuvo otros montos en 1 persona');
    expect(texto).toContain('Ana Prueba');
    expect(texto).toContain('+$200');
    // Una nómina con liquidaciones solo se corrige tras cerrarla: el aviso no lo impide.
    expect(fixture.componentInstance.todoCumplido()).toBe(true);
    expect(fixture.componentInstance.confirmacion()?.mensaje).toContain(
      'otros montos en 1 persona',
    );
  });

  it('ignora la verificación de un cálculo anterior', async () => {
    const texto = await esperar(await crear(9));
    expect(texto).toContain('Requisitos, 8 de 8');
    expect(texto).not.toContain('Montos que no coinciden');
  });

  it('si no se puede leer la verificación, el cierre carga igual', async () => {
    const fixture = await crear(10);
    verificaciones.obtenerUltima.mockRejectedValue(new Error('red'));
    const texto = await esperar(fixture);
    expect(texto).toContain('Requisitos, 8 de 8');
    expect(fixture.componentInstance.error()).toBeNull();
  });

  it('sin los nombres igual muestra las diferencias', async () => {
    const fixture = await crear(10);
    verificaciones.listarIdentidades.mockRejectedValue(new Error('red'));
    expect(await esperar(fixture)).toContain('Trabajador 5');
  });
});
