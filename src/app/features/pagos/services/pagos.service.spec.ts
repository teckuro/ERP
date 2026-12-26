import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PagosRepository } from '../data-access/pagos.repository';
import { PagosService } from './pagos.service';

describe('PagosService', () => {
  const repository = {
    listarPendientes: vi.fn(),
    listarArchivos: vi.fn(),
    listarCuentas: vi.fn(),
    listarRechazados: vi.fn(),
    listarEnCorreccion: vi.fn(),
    contenido: vi.fn(),
    origen: vi.fn(),
  };
  let servicio: PagosService;

  beforeEach(() => {
    vi.resetAllMocks();
    repository.listarEnCorreccion.mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [{ provide: PagosRepository, useValue: repository }],
    });
    servicio = TestBed.inject(PagosService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('arma las filas, cuenta los rechazados y deja solo las cuentas activas', async () => {
    repository.listarPendientes.mockResolvedValue([
      {
        origen: 'finiquito',
        id_origen: 4,
        id_persona: 7,
        nombre: 'Ana Prueba',
        rut: '11111111',
        dv: '1',
        periodo: '2026-11',
        monto: '1000',
        estado: 'listo',
        anticipo: '500',
      },
    ]);
    repository.listarArchivos.mockResolvedValue([
      { id_archivo: 3, id_cuenta_empresa: 5, total: '1000', cantidad: 2, estado: 'conciliado' },
    ]);
    repository.listarCuentas.mockResolvedValue([
      { id_cuenta_empresa: 5, cuenta_final: '7782', activa: false, banco: { nombre: 'Banco X' } },
    ]);
    repository.listarRechazados.mockResolvedValue([{ id_archivo: 3 }, { id_archivo: 9 }]);

    const datos = await servicio.cargar();

    expect(datos.pendientes[0]).toMatchObject({
      id: 'finiquito-4',
      rut: '11.111.111-1',
      periodo: '2026-11',
      monto: 1000,
      anticipo: 500,
    });
    expect(datos.archivos[0]).toMatchObject({
      rechazados: 1,
      cuenta: 'Banco X, terminada en 7782',
    });
    expect(datos.cuentas).toEqual([]);
  });

  it('lo de una nómina reabierta no queda listo para pagar', async () => {
    const pago = { rut: '11111111', dv: '1', periodo: '2026-07', monto: 1000, estado: 'listo' };
    repository.listarPendientes.mockResolvedValue([
      { ...pago, origen: 'liquidacion', id_origen: 1, nombre: 'Ana' },
      { ...pago, origen: 'liquidacion', id_origen: 2, nombre: 'Beto' },
      { ...pago, origen: 'finiquito', id_origen: 1, nombre: 'Caro' },
    ]);
    for (const lista of ['listarArchivos', 'listarCuentas', 'listarRechazados'] as const) {
      repository[lista].mockResolvedValue([]);
    }
    repository.listarEnCorreccion.mockResolvedValue([1]);

    const { pendientes } = await servicio.cargar();

    expect(pendientes.map((p) => p.estado)).toEqual(['en_correccion', 'listo', 'listo']);
  });

  beforeEach(() =>
    repository.origen.mockResolvedValue({ banco_codigo: '001', numero_cuenta: '0001' }),
  );

  it('descarga con un nombre sin datos personales', async () => {
    repository.contenido.mockResolvedValue([
      { rut: '11111111', dv: '1', nombre: 'Ana Prueba', numero_cuenta: '0001', monto: 1000 },
    ]);
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('pagos-2026-12-30-3.xlsx');
    });
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    await servicio.descargar({ id: 3, fecha: '2026-12-30' });
    expect(clic).toHaveBeenCalled();
  });

  it('un contenido vacío no genera archivo', async () => {
    repository.contenido.mockResolvedValue([]);
    await expect(servicio.descargar({ id: 3, fecha: '2026-12-30' })).rejects.toThrow('no tiene');
  });
});
