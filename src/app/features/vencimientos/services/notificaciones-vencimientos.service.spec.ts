import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ErpPermisosRemuneracionesService } from '../../../core/auth/erp-permisos-remuneraciones.service';
import { AuthService } from '../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../core/auth/testing/erp-permisos.stub';
import { NotificacionesVencimientosService } from './notificaciones-vencimientos.service';
import { VencimientosService } from './vencimientos.service';

const vacia = { declaraciones: [], sueldos: [], contratos: [], vacaciones: [], licencias: [] };

describe('NotificacionesVencimientosService', () => {
  const cargar = vi.fn();
  let servicio: NotificacionesVencimientosService;

  beforeEach(() => {
    cargar.mockReset();
    cargar.mockImplementation((hoy: string) =>
      Promise.resolve({
        entrada: {
          ...vacia,
          hoy,
          recordatorios: [{ id: 5, titulo: 'Revisar', fecha: hoy, detalle: null, listo: false }],
        },
        fallos: ['contratos'],
        todoFallo: false,
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub({ soloConsulta: true }),
        { provide: AuthService, useValue: { currentUser: () => ({ id: 'u1' }) } },
        { provide: VencimientosService, useValue: { cargar } },
      ],
    });
    servicio = TestBed.inject(NotificacionesVencimientosService);
  });

  it('entrega los plazos y dice qué no se pudo leer', async () => {
    const carga = await servicio.cargar();
    expect(carga.notificaciones.map((n) => n.titulo)).toEqual(['Revisar']);
    expect(carga.avisoFallos).toBe('No se pudo leer: contratos.');
  });

  it('solo pide las fuentes que el perfil puede ver', async () => {
    const permisos = TestBed.inject(ErpPermisosRemuneracionesService)
      .permisosModulos as unknown as { set: (v: Record<string, unknown>) => void };
    permisos.set({
      nominas: { ver: true },
      liquidaciones: { ver: false },
      empleados: { ver: false },
      licencias: { ver: true },
    });
    await servicio.cargar();
    expect(cargar).toHaveBeenCalledWith(expect.any(String), {
      nomina: false,
      empleados: false,
      licencias: true,
    });
  });

  it('sin permisos leídos no pide nada y falla', async () => {
    (
      TestBed.inject(ErpPermisosRemuneracionesService).errorCarga as unknown as {
        set: (v: boolean) => void;
      }
    ).set(true);
    await expect(servicio.cargar()).rejects.toThrow();
    expect(cargar).not.toHaveBeenCalled();
  });

  it('falla si ninguna fuente respondió, en vez de decir que está al día', async () => {
    cargar.mockResolvedValue({ entrada: vacia, fallos: ['licencias'], todoFallo: true });
    await expect(servicio.cargar()).rejects.toThrow();
  });
});
