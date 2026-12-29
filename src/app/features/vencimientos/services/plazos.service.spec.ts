import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../core/auth/testing/erp-permisos.stub';
import { CambiosMesService } from '../../../core/services/cambios-mes.service';
import { PlazosService } from './plazos.service';
import { VencimientosService } from './vencimientos.service';

const carga = (fallos: string[] = []) => ({
  entrada: {
    hoy: '2026-12-29',
    declaraciones: [],
    sueldos: [],
    contratos: [],
    vacaciones: [],
    licencias: [],
  },
  fallos,
  todoFallo: false,
});

describe('PlazosService', () => {
  const cargar = vi.fn();
  const usuario = signal<{ id: string } | null>({ id: 'u1' });
  let servicio: PlazosService;

  beforeEach(() => {
    cargar.mockReset().mockResolvedValue(carga());
    usuario.set({ id: 'u1' });
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub(),
        { provide: VencimientosService, useValue: { cargar } },
        { provide: AuthService, useValue: { currentUser: usuario } },
      ],
    });
    servicio = TestBed.inject(PlazosService);
  });

  it('reusa la lectura entre pantallas', async () => {
    await Promise.all([servicio.leer(), servicio.leer()]);
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it('vuelve a leer si alguien guardó algo, si cambia la persona o si se pide', async () => {
    await servicio.leer();
    TestBed.inject(CambiosMesService).avisar();
    await servicio.leer();
    usuario.set({ id: 'u2' });
    await servicio.leer();
    await servicio.leer(true);
    expect(cargar).toHaveBeenCalledTimes(4);
  });

  it('la campana y Vencimientos comparten solo la lectura en curso', async () => {
    const acceso = { nomina: true, empleados: true, licencias: true };
    await Promise.all([
      servicio.cargar('2026-12-29', acceso, 'reciente'),
      servicio.cargar('2026-12-29', acceso, 'en-curso'),
    ]);
    expect(cargar).toHaveBeenCalledTimes(1);
    await servicio.cargar('2026-12-29', acceso, 'en-curso');
    expect(cargar).toHaveBeenCalledTimes(2);
  });

  it('con una fuente caída falla y no lo recuerda', async () => {
    cargar.mockResolvedValueOnce(carga(['contratos']));
    await expect(servicio.leer()).rejects.toThrow();
    await expect(servicio.leer()).resolves.toMatchObject({ conNomina: true });
  });
});
