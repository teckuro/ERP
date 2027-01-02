import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { sumarDias } from '../../../../shared/dominio/feriados';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { LicenciasMedicasService } from '../../../licencias-medicas/services/licencias-medicas.service';
import { crearNominaResumen } from '../../../nomina-mensual/models/nomina-periodo.models';
import { NovedadesMensualesService } from '../../../nomina-mensual/novedades/services/novedades-mensuales.service';
import { NominaPeriodoService } from '../../../nomina-mensual/services/nomina-periodo.service';
import { ParametrosGeneralesService } from '../../../parametros-generales/services/parametros-generales.service';
import { AvanceMesService } from '../../../proceso-mes/services/avance-mes.service';
import { hoyEnSantiago } from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import type { Recordatorio } from '../../../vencimientos/models/vencimiento.model';
import { construirVencimientos } from '../../../vencimientos/rules/vencimientos.rules';
import { PlazosService } from '../../../vencimientos/services/plazos.service';
import { VencimientosService } from '../../../vencimientos/services/vencimientos.service';
import { ResumenContainer } from './resumen-container';

const HOY = hoyEnSantiago(new Date());
const MES = HOY.slice(0, 7);

describe('ResumenContainer', () => {
  let fixture: ComponentFixture<ResumenContainer>;
  let recordatorios: Recordatorio[];
  const plazos = { leer: vi.fn() };
  const avance = { delMes: vi.fn() };
  const nominas = { listarResumenes: vi.fn() };
  const empleados = { listarConCompletitud: vi.fn() };
  const novedades = { listarNovedadesPeriodo: vi.fn() };
  const parametros = { obtenerUltimoHastaPeriodo: vi.fn() };
  const vencimientos = { crearRecordatorio: vi.fn(), marcarRecordatorio: vi.fn() };
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent!.replace(/\s+/g, ' ');
  const boton = (selector: string) => el().querySelector<HTMLButtonElement>(selector);
  const esperar = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((listo) => setTimeout(listo));
      fixture.detectChanges();
    }
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    recordatorios = [
      { id: 1, titulo: 'Llamar a la mutual', fecha: HOY, detalle: null, listo: false },
      { id: 2, titulo: 'Pedir el seguro', fecha: sumarDias(HOY, 40), detalle: null, listo: false },
    ];
    plazos.leer.mockImplementation(() =>
      Promise.resolve({
        hoy: HOY,
        conNomina: true,
        vencimientos: construirVencimientos({
          hoy: HOY,
          declaraciones: [],
          sueldos: [
            {
              periodo: MES,
              nomina: { id: 'n1', estado: 'calculada', fechaPago: HOY },
              pagados: false,
            },
          ],
          contratos: [],
          vacaciones: [],
          licencias: [],
          recordatorios,
        }),
      }),
    );
    avance.delMes.mockResolvedValue({
      listas: 0,
      siguiente: null,
      etapas: [
        {
          id: 'nomina',
          nombre: 'Nómina',
          estado: 'pendiente',
          nota: '',
          titulo: 'Cerrar la nómina del mes',
          detalle: 'Está calculada.',
          accion: 'Continuar en Cierre',
          pantalla: '/n',
          ruta: '/remuneraciones/nominas/n1',
        },
      ],
    });
    nominas.listarResumenes.mockResolvedValue([
      crearNominaResumen({
        id: 'n1',
        periodo: MES,
        estado: 'calculada',
        tipo: 'mensual',
        naturaleza: 'liquidacion_legal',
        totalHaberes: 1_000_000,
        totalLiquido: 800_000,
        totalDescuentos: 200_000,
      }),
    ]);
    empleados.listarConCompletitud.mockResolvedValue([]);
    novedades.listarNovedadesPeriodo.mockResolvedValue([]);
    parametros.obtenerUltimoHastaPeriodo.mockResolvedValue(null);
  });

  async function crear(soloConsulta = false) {
    TestBed.configureTestingModule({
      imports: [ResumenContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: PlazosService, useValue: plazos },
        { provide: AvanceMesService, useValue: avance },
        { provide: NominaPeriodoService, useValue: nominas },
        { provide: EmpleadosService, useValue: empleados },
        { provide: LicenciasMedicasService, useValue: { listar: () => Promise.resolve([]) } },
        { provide: NovedadesMensualesService, useValue: novedades },
        { provide: ParametrosGeneralesService, useValue: parametros },
        { provide: VencimientosService, useValue: vencimientos },
      ],
    });
    fixture = TestBed.createComponent(ResumenContainer);
    fixture.detectChanges();
  }

  it('mientras carga no afirma que todo está al día', async () => {
    plazos.leer.mockReturnValue(new Promise(() => undefined));
    await crear();
    await esperar();
    expect(texto()).toContain('Cargando los pendientes');
    expect(texto()).not.toContain('Nada pendiente');
  });

  it('dice qué hacer, lleva a la pantalla y avisa lo mismo en la campana', async () => {
    await crear();
    await esperar();
    expect(texto()).toContain('Cierre la nómina del mes');
    expect(texto()).toContain('Vence hoy');
    const enlace = el().querySelector<HTMLAnchorElement>('.lidera a')!;
    expect(enlace.getAttribute('href')).toBe('/remuneraciones/nominas/n1');
    const aviso = TestBed.inject(ShellPageContextService).context().aviso;
    expect(aviso).toMatchObject({ titulo: 'Cierre la nómina del mes', cantidad: 1 });
  });

  it('cambiar el mes trae sus datos, pero lo pendiente sigue siendo lo de hoy', async () => {
    await crear();
    await esperar();
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-03');
    await esperar();
    expect(empleados.listarConCompletitud).toHaveBeenLastCalledWith('2026-03');
    expect(novedades.listarNovedadesPeriodo).toHaveBeenCalledTimes(1);
    expect(novedades.listarNovedadesPeriodo).toHaveBeenCalledWith(MES);
    expect(avance.delMes).toHaveBeenCalledTimes(1);
    expect(texto()).toContain('Costo de marzo de 2026');
    expect(texto()).toContain('Cierre la nómina del mes');
  });

  it('elegir un mes en el gráfico cambia el costo sin cambiar el mes de trabajo', async () => {
    await crear();
    await esperar();
    expect(texto()).toContain('$1.000.000');
    const meses = el().querySelectorAll<HTMLButtonElement>('app-grafico-costo button');
    expect(meses).toHaveLength(12);
    meses[10].click();
    await esperar();
    expect(texto()).toContain('Sin calcular');
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe(MES);
    [...el().querySelectorAll('button')].find((b) => b.textContent?.includes('Volver a'))!.click();
    await esperar();
    expect(texto()).toContain('$1.000.000');
  });

  it('si falla el calendario lo dice, mantiene lo pendiente y deja reintentar', async () => {
    plazos.leer.mockRejectedValueOnce(new Error('red'));
    await crear();
    await esperar();
    expect(texto()).toContain('No se pudo leer el calendario');
    expect(texto()).toContain('Cierre la nómina del mes');
    [...el().querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Reintentar'))!
      .click();
    await esperar();
    expect(texto()).not.toContain('No se pudo leer el calendario');
  });

  it('si falla una fuente la nombra, sin mostrar el error técnico', async () => {
    nominas.listarResumenes.mockRejectedValue(new Error('PGRST500'));
    await crear();
    await esperar();
    expect(texto()).toContain('No pudimos cargar nóminas');
    expect(texto()).toContain('No hay datos de nóminas');
    expect(texto()).not.toContain('PGRST500');
  });

  it('marca un recordatorio y lo deja a la vista para deshacerlo', async () => {
    vencimientos.marcarRecordatorio.mockImplementation((id: number, listo: boolean) => {
      recordatorios = recordatorios.map((r) => (r.id === id ? { ...r, listo } : r));
      return Promise.resolve();
    });
    await crear();
    await esperar();
    expect(boton('[data-testid="abrir-recordatorios"]')!.textContent).toContain('1 más');
    boton('[data-testid="abrir-recordatorios"]')!.click();
    await esperar();
    const casilla = el().querySelector<HTMLInputElement>('app-panel-recordatorios input')!;
    casilla.click();
    await esperar();
    expect(vencimientos.marcarRecordatorio).toHaveBeenCalledWith(1, true);
    expect(el().querySelector('app-panel-recordatorios .listo')?.textContent).toContain('mutual');
    expect(boton('[data-testid="abrir-recordatorios"]')!.textContent).toContain('pedir el seguro');
  });

  it('crea un recordatorio y, si falla, no pierde lo escrito', async () => {
    vencimientos.crearRecordatorio.mockRejectedValueOnce(new Error('Failed to fetch'));
    vencimientos.crearRecordatorio.mockResolvedValue(undefined);
    await crear();
    await esperar();
    const pantalla = fixture.componentInstance;
    const nuevo = { titulo: 'Renovar', fecha: sumarDias(HOY, 3), detalle: '' };
    pantalla.nuevoRecordatorio();
    await pantalla.crear(nuevo);
    await esperar();
    expect(el().querySelector('app-panel-nuevo-recordatorio [role="alert"]')).not.toBeNull();
    await pantalla.crear(nuevo);
    await esperar();
    expect(el().querySelector('app-panel-nuevo-recordatorio')).toBeNull();
    expect(pantalla.panel()).toEqual({ tipo: 'lista', dia: nuevo.fecha });
  });

  it('en solo consulta no ofrece escribir y los botones solo muestran', async () => {
    await crear(true);
    await esperar();
    expect(boton('.res-recor__mas')).toBeNull();
    expect(texto()).toContain('Cerrar la nómina del mes');
    expect(texto()).toContain('Ver detalle');
    boton('[data-testid="abrir-recordatorios"]')!.click();
    await esperar();
    expect(boton('[data-testid="nuevo-recordatorio"]')).toBeNull();
    expect(el().querySelector<HTMLInputElement>('app-panel-recordatorios input')!.disabled).toBe(
      true,
    );
    await fixture.componentInstance.marcar({ id: 1, listo: true });
    expect(vencimientos.marcarRecordatorio).not.toHaveBeenCalled();
  });
});
