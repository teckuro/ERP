import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CambiosSinGuardarService } from '../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { CambiosMesService } from '../../../../core/services/cambios-mes.service';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { EmpleadosService } from '../../../empleados/services/empleados.service';
import { HaberesDescuentosService } from '../../services/haberes-descuentos.service';
import { HaberesDescuentosContainer } from './haberes-descuentos-container';

const RUTA = '/remuneraciones/haberes-descuentos';
const BONO = {
  idAsignacion: 1,
  idPersona: 10,
  idConcepto: 20,
  idContrato: 100,
  nombreConcepto: 'Bono ficticio',
  codigoConcepto: 'BONO',
  codigoLre: '2101',
  tipoConcepto: 'HABER',
  naturalezaConcepto: 'IMPONIBLE',
  tipoValor: 'FIJO',
  monto: 50_000,
  periodicidad: 'MENSUAL',
  vigenciaInicio: '2026-05-01',
  vigenciaFin: null,
  observacion: null,
  estado: true,
  estadoVigencia: 'ACTIVA',
  estadoVigenciaEtiqueta: 'Activa',
};
const VENCIDO = {
  ...BONO,
  idAsignacion: 2,
  nombreConcepto: 'Préstamo ficticio',
  observacion: 'Última cuota pagada',
  estadoVigencia: 'VENCIDA',
  estadoVigenciaEtiqueta: 'Vencida',
};

describe('HaberesDescuentosContainer', () => {
  let fixture: ComponentFixture<HaberesDescuentosContainer>;
  const empleados = { listar: vi.fn() };
  const servicio = {
    listarConceptos: vi.fn(),
    listarContratosPersona: vi.fn(),
    listarPorPersona: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    cerrarAsignacion: vi.fn(),
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  const conTexto = (texto: string, zona = '') =>
    [...el().querySelectorAll<HTMLButtonElement>(`${zona} button`)].find(
      (b) => b.textContent?.trim() === texto,
    );
  const esperar = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((listo) => setTimeout(listo));
      fixture.detectChanges();
    }
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    empleados.listar.mockResolvedValue([
      {
        id: 10,
        rut: '11.111.111-1',
        nombre: 'Ana Prueba',
        cargo: 'Analista',
        estadoFicha: 'VALIDO',
      },
    ]);
    servicio.listarConceptos.mockResolvedValue([
      {
        idConcepto: 20,
        codigo: 'BONO',
        nombre: 'Bono ficticio',
        tipo: 'HABER',
        naturaleza: 'IMPONIBLE',
        codigoLre: '2101',
      },
    ]);
    servicio.listarContratosPersona.mockResolvedValue([
      { idContrato: 100, etiqueta: 'Indefinido' },
    ]);
    servicio.listarPorPersona.mockResolvedValue([BONO]);
  });

  afterEach(() => localStorage.clear());

  async function abrir(enlace = RUTA, opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [HaberesDescuentosContainer],
      providers: [
        provideRouter([
          { path: 'remuneraciones/haberes-descuentos', component: HaberesDescuentosContainer },
        ]),
        provideErpPermisosStub(opciones),
        { provide: EmpleadosService, useValue: empleados },
        { provide: HaberesDescuentosService, useValue: servicio },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(enlace);
    fixture = TestBed.createComponent(HaberesDescuentosContainer);
    fixture.detectChanges();
    await esperar();
    return fixture.componentInstance;
  }

  it('sin persona pide elegir una', async () => {
    await abrir();
    expect(el().textContent).toContain('Elija un trabajador');
    expect(servicio.listarPorPersona).not.toHaveBeenCalled();
  });

  it('si no cargan los trabajadores lo dice y deja reintentar', async () => {
    empleados.listar.mockRejectedValueOnce(new Error('Failed to fetch'));
    await abrir();
    expect(el().textContent).toContain('No hay conexión con el servidor');
    conTexto('Reintentar')!.click();
    await esperar();
    expect(el().textContent).not.toContain('No hay conexión');
  });

  it('el enlace de la ficha abre los movimientos de esa persona', async () => {
    const container = await abrir(`${RUTA}?persona=10`);
    expect(container.personaId()).toBe(10);
    expect(el().textContent).toContain('Bono ficticio');
    expect(el().textContent).toContain('$50.000');
  });

  it('registrar desde el enlace guarda en el único contrato y avisa al mes', async () => {
    const container = await abrir('/remuneraciones/haberes-descuentos?persona=10&accion=registrar');
    const version = TestBed.inject(CambiosMesService).version();
    expect(el().querySelector('app-panel-lateral')?.textContent).toContain(
      'Registrar movimiento fijo',
    );
    boton('guardar-movimiento-fijo')!.click();
    await esperar();
    expect(el().textContent).toContain('Elija el concepto.');
    expect(servicio.crear).not.toHaveBeenCalled();

    await container.guardar({
      idConcepto: 20,
      idContrato: null,
      tipoValor: 'FIJO',
      valor: '80.000',
      periodicidad: 'MENSUAL',
      desde: '2026-07-01',
      hasta: '',
      observacion: '',
      activo: true,
    });
    await esperar();
    expect(servicio.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        idPersona: 10,
        idContrato: 100,
        monto: 80_000,
        tipohaber: 'IMPONIBLE',
      }),
    );
    expect(TestBed.inject(CambiosMesService).version()).toBe(version + 1);
    expect(el().querySelector('app-panel-lateral')).toBeNull();
    expect(el().textContent).toContain('Movimiento fijo registrado');
    expect(TestBed.inject(Router).url).toBe(`${RUTA}?persona=10`);
  });

  it('si falla al guardar, el panel sigue abierto con lo escrito y sin detalles técnicos', async () => {
    servicio.actualizar.mockRejectedValue({ code: '42501', message: 'permission denied' });
    await abrir(`${RUTA}?persona=10`);
    boton('abrir-movimiento-fijo')!.click();
    await esperar();
    const valor = el().querySelector<HTMLInputElement>('#fijo-valor')!;
    expect(valor.value).toBe('50000');
    valor.value = '60.000';
    valor.dispatchEvent(new Event('input'));
    await esperar();
    boton('guardar-movimiento-fijo')!.click();
    await esperar();
    expect(servicio.actualizar).toHaveBeenCalledWith(1, expect.objectContaining({ monto: 60_000 }));
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('solo consulta');
    expect(el().textContent).not.toContain('permission denied');
    expect(el().querySelector<HTMLInputElement>('#fijo-valor')!.value).toBe('60.000');
  });

  it('cerrar con cambios pregunta antes de descartar', async () => {
    await abrir('/remuneraciones/haberes-descuentos?persona=10&accion=registrar');
    const valor = el().querySelector<HTMLInputElement>('#fijo-valor')!;
    valor.value = '1';
    valor.dispatchEvent(new Event('input'));
    await esperar();
    el().querySelector<HTMLButtonElement>('.panel-lateral__x')!.click();
    await esperar();
    expect(el().querySelector('app-panel-lateral')).not.toBeNull();
    TestBed.inject(CambiosSinGuardarService).descartar();
    await esperar();
    expect(el().querySelector('app-panel-lateral')).toBeNull();
  });

  it('terminar pide confirmar una vez', async () => {
    await abrir(`${RUTA}?persona=10`);
    boton('terminar-movimiento-fijo')!.click();
    await esperar();
    expect(servicio.cerrarAsignacion).not.toHaveBeenCalled();
    conTexto('Terminar', 'app-message-box')!.click();
    await esperar();
    expect(servicio.cerrarAsignacion).toHaveBeenCalledWith(1);
    expect(el().querySelector('app-message-box')).toBeNull();
    expect(el().textContent).toContain('Movimiento fijo terminado');
  });

  it('lo vencido se puede ver, no cambiar', async () => {
    servicio.listarPorPersona.mockResolvedValue([VENCIDO]);
    const container = await abrir(`${RUTA}?persona=10`);
    container.abrir(container.filas()[0]);
    await esperar();
    expect(el().querySelector('app-panel-lateral')?.textContent).toContain('Última cuota pagada');
    expect(boton('guardar-movimiento-fijo')).toBeNull();
  });

  it('con solo consulta no hay cómo escribir, ni desde el enlace', async () => {
    const container = await abrir(
      '/remuneraciones/haberes-descuentos?persona=10&accion=registrar',
      { soloConsulta: true },
    );
    expect(container.panel()).toBeNull();
    expect(conTexto('Registrar movimiento fijo')).toBeUndefined();
    expect(boton('terminar-movimiento-fijo')).toBeNull();
    boton('abrir-movimiento-fijo')!.click();
    await esperar();
    expect(boton('guardar-movimiento-fijo')).toBeNull();
  });

  it('una respuesta atrasada no pisa a la persona elegida después', async () => {
    let responder!: (filas: unknown[]) => void;
    servicio.listarPorPersona.mockImplementation((id: number) =>
      id === 10 ? new Promise((listo) => (responder = listo)) : Promise.resolve([VENCIDO]),
    );
    const container = await abrir(`${RUTA}?persona=10`);
    container.elegirPersona(11);
    await esperar();
    responder([BONO]);
    await esperar();
    expect(container.filas().map(({ idAsignacion }) => idAsignacion)).toEqual([2]);
  });

  it('al cambiar el mes se vuelve a consultar', async () => {
    await abrir(`${RUTA}?persona=10`);
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-03');
    await esperar();
    const fecha = servicio.listarPorPersona.mock.lastCall![1] as Date;
    expect([fecha.getFullYear(), fecha.getMonth()]).toEqual([2026, 2]);
  });
});
