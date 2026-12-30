import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { PeriodoActivoService } from '../../../../core/services/periodo-activo.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PagosService } from '../../services/pagos.service';
import {
  archivoFicticio,
  datosFicticios,
  detalleFicticio,
  pagoFicticio,
} from '../../testing/pagos.fixtures';
import { PagosContainer } from './pagos-container';

describe('PagosContainer', () => {
  let fixture: ComponentFixture<PagosContainer>;
  const servicio = {
    cargar: vi.fn(),
    detalle: vi.fn(),
    catalogos: vi.fn(),
    guardarCuenta: vi.fn(),
    crearArchivo: vi.fn(),
    descargar: vi.fn(),
    registrarResultado: vi.fn(),
    anular: vi.fn(),
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const aviso = () => TestBed.inject(ShellPageContextService).context().aviso;
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.cargar.mockResolvedValue(datosFicticios());
    servicio.detalle.mockResolvedValue([detalleFicticio()]);
    servicio.catalogos.mockResolvedValue({ bancos: [], tipos: [] });
  });

  async function crear(opciones: { soloConsulta?: boolean } = {}) {
    TestBed.configureTestingModule({
      imports: [PagosContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub(opciones),
        { provide: PagosService, useValue: servicio },
      ],
    });
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-12');
    fixture = TestBed.createComponent(PagosContainer);
    fixture.detectChanges();
    await esperar();
    await esperar();
    return fixture.componentInstance;
  }

  it('mientras carga no publica avisos', async () => {
    servicio.cargar.mockReturnValue(new Promise(() => undefined));
    const container = await crear();
    expect(container.cargando()).toBe(true);
    expect(aviso()).toBeUndefined();
  });

  it('muestra el error de carga traducido', async () => {
    servicio.cargar.mockRejectedValue(new TypeError('Failed to fetch'));
    const container = await crear();
    expect(container.errorCarga()).toContain('conexión');
    expect(aviso()).toBeUndefined();
  });

  it('sin pagos muestra el estado vacío', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ pendientes: [] }));
    await crear();
    expect(el().textContent).toContain('No hay pagos pendientes');
  });

  it('muestra solo el mes elegido y avisa lo que falta pagar de otros', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({
        pendientes: [
          pagoFicticio(),
          pagoFicticio({ id: 'liquidacion-2', nombre: 'Beto Prueba', periodo: '2026-10' }),
        ],
      }),
    );
    const container = await crear();
    expect(container.pagos().map((p) => p.nombre)).toEqual(['Ana Prueba Rojas']);
    const otros = boton('otros-meses')!;
    expect(otros.textContent).toContain('Octubre 2026: 1 pago');
    container.verPago('liquidacion-1');
    otros.querySelector('button')!.click();
    await esperar();
    expect(container.panel()).toBeNull();
    expect(container.pagos().map((p) => p.nombre)).toEqual(['Beto Prueba']);
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-10');
    expect(boton('otros-meses')!.textContent).toContain('Diciembre 2026: 1 pago');
    expect(servicio.cargar).toHaveBeenCalledOnce();
  });

  it('el aviso de otros meses se quita con la X y no vuelve al cambiar de mes', async () => {
    sessionStorage.clear();
    servicio.cargar.mockResolvedValue(
      datosFicticios({
        pendientes: [
          pagoFicticio(),
          pagoFicticio({ id: 'liquidacion-2', nombre: 'Beto Prueba', periodo: '2026-10' }),
        ],
      }),
    );
    const container = await crear();
    el().querySelector<HTMLButtonElement>('button[aria-label="Cerrar aviso"]')!.click();
    await esperar();
    expect(boton('otros-meses')).toBeNull();
    container.irAlMes('2026-10');
    await esperar();
    expect(boton('otros-meses')).toBeNull();
    expect(container.pagos().map((p) => p.nombre)).toEqual(['Beto Prueba']);
    sessionStorage.clear();
  });

  it('el aviso ofrece crear el archivo con lo que está listo', async () => {
    const container = await crear();
    aviso()!.accion!.ejecutar();
    await esperar();
    expect(container.panel()).toEqual({ tipo: 'crear', ids: ['liquidacion-1'] });
    expect(el().textContent).toContain('Crear el archivo no mueve dinero');
  });

  it('crea el archivo y lo abre', async () => {
    const container = await crear();
    servicio.crearArchivo.mockResolvedValue(3);
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [], archivos: [archivoFicticio()] }),
    );
    container.crear(['liquidacion-1']);
    await esperar();
    boton('guardar-archivo')!.click();
    await esperar();
    await esperar();
    expect(servicio.crearArchivo).toHaveBeenCalledWith(
      expect.objectContaining({
        idCuenta: 5,
        glosa: 'Sueldos diciembre',
        total: 850_000,
        origenes: [{ origen: 'liquidacion', id: 1 }],
      }),
    );
    expect(container.panel()).toEqual({ tipo: 'archivo', id: 3 });
    expect(container.pestana()).toBe('archivos');
  });

  it('el rechazo de la base se muestra y no se pierde lo escrito', async () => {
    const container = await crear();
    servicio.crearArchivo.mockRejectedValue(new Error('Hay pagos que cambiaron.'));
    container.crear(['liquidacion-1']);
    await esperar();
    boton('guardar-archivo')!.click();
    await esperar();
    await esperar();
    expect(el().textContent).toContain('Hay pagos que cambiaron.');
    expect(container.panel()?.tipo).toBe('crear');
  });

  it('sin cuentas de la empresa ofrece agregar una', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ cuentas: [] }));
    const container = await crear();
    container.crear(['liquidacion-1']);
    await esperar();
    expect(servicio.catalogos).toHaveBeenCalled();
    expect(boton('guardar-archivo')!.textContent).toContain('Agregar cuenta');
  });

  it('si todos los pagos quedan fuera, «Crear archivo» lo dice y no envía', async () => {
    const container = await crear();
    container.crear(['liquidacion-1']);
    await esperar();
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ estado: 'por_autorizar' })] }),
    );
    await container.cargar();
    await esperar();
    boton('guardar-archivo')!.click();
    await esperar();
    expect(el().textContent).toContain('No hay pagos listos para enviar.');
    expect(servicio.crearArchivo).not.toHaveBeenCalled();
  });

  it('si a todos les falta la autorización, dice dónde darla', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ estado: 'por_autorizar' })] }),
    );
    const container = await crear();
    container.crear(['liquidacion-1']);
    await esperar();
    expect(container.panel()).toBeNull();
    expect(el().textContent).toContain('Falta autorizar los pagos. Hágalo en Liquidaciones.');
  });

  it('el detalle del sueldo avisa del anticipo del mes', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ anticipo: 100_000 })] }),
    );
    const container = await crear();
    container.verPago('liquidacion-1');
    await esperar();
    expect(boton('aviso-anticipo')!.textContent).toMatch(/anticipo de \$\s?100\.000 este mes/);
  });

  it('un pago por autorizar abre su liquidación, en el mes que corresponde', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ estado: 'por_autorizar' })] }),
    );
    const container = await crear();
    container.verPago('liquidacion-1');
    await esperar();
    expect(boton('ir-autorizar')!.getAttribute('href')).toBe(
      '/remuneraciones/liquidaciones?liquidacion=1',
    );
    expect(boton('crear-desde-pago')).toBeNull();
  });

  it('un pago de una nómina reabierta no se ofrece y manda a Nóminas', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ estado: 'en_correccion' })] }),
    );
    const container = await crear();
    container.verPago('liquidacion-1');
    await esperar();
    expect(el().textContent).toContain('se reabrió y el monto puede cambiar');
    expect(boton('ir-nominas')!.getAttribute('href')).toBe('/remuneraciones/nominas');
    expect(boton('crear-desde-pago')).toBeNull();
    container.crear(['liquidacion-1']);
    await esperar();
    expect(boton('guardar-archivo')).toBeNull();
  });

  it('un pago sin cuenta lleva a la ficha', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ pendientes: [pagoFicticio({ estado: 'sin_cuenta' })] }),
    );
    const container = await crear();
    container.verPago('liquidacion-1');
    await esperar();
    expect(boton('ver-ficha')!.getAttribute('href')).toBe('/empleados/7');
    expect(boton('ver-ficha')!.textContent).toContain('Corregir ficha');
  });

  it('no ofrece registrar el resultado antes de la fecha de pago', async () => {
    servicio.cargar.mockResolvedValue(
      datosFicticios({ archivos: [archivoFicticio({ fecha: '2999-01-01' })] }),
    );
    const container = await crear();
    container.resultado(3);
    await esperar();
    expect(container.panel()).toEqual({ tipo: 'archivo', id: 3 });
    expect(boton('registrar-resultado')!.hasAttribute('disabled')).toBe(true);
  });

  it('registra el resultado y los rechazos', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ archivos: [archivoFicticio()] }));
    const container = await crear();
    container.resultado(3);
    await esperar();
    el().querySelector<HTMLInputElement>('.fila input')!.click();
    await esperar();
    boton('guardar-resultado')!.click();
    await esperar();
    expect(el().textContent).toContain('Elija el motivo.');
    expect(servicio.registrarResultado).not.toHaveBeenCalled();
    const motivo = el().querySelector<HTMLSelectElement>('app-panel-resultado-pago select')!;
    motivo.value = 'Cuenta bloqueada';
    motivo.dispatchEvent(new Event('change'));
    boton('guardar-resultado')!.click();
    await esperar();
    expect(servicio.registrarResultado).toHaveBeenCalledWith(3, [
      { idDetalle: 11, motivo: 'Cuenta bloqueada' },
    ]);
  });

  it('anular pide confirmación', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ archivos: [archivoFicticio()] }));
    const container = await crear();
    container.verArchivo(3);
    await esperar();
    boton('anular-archivo')!.click();
    await esperar();
    expect(el().textContent).toContain('¿Anular este archivo?');
    expect(servicio.anular).not.toHaveBeenCalled();
  });

  it('con solo consulta no hay escritura ni descarga', async () => {
    servicio.cargar.mockResolvedValue(datosFicticios({ archivos: [archivoFicticio()] }));
    const container = await crear({ soloConsulta: true });
    expect(aviso()?.accion).toBeUndefined();
    container.crear(['liquidacion-1']);
    expect(container.panel()).toBeNull();
    container.verArchivo(3);
    await esperar();
    expect(boton('registrar-resultado')).toBeNull();
    expect(boton('descargar-archivo')).toBeNull();
    expect(boton('anular-archivo')).toBeNull();
    await container.descargar(3);
    expect(servicio.descargar).not.toHaveBeenCalled();
  });
});
