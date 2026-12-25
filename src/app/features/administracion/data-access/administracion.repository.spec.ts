import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { AdministracionRepository } from './administracion.repository';

describe('AdministracionRepository.listarCambios', () => {
  const consulta = { select: vi.fn(), order: vi.fn(), limit: vi.fn() };
  const from = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    from.mockReturnValue(consulta);
    consulta.select.mockReturnValue(consulta);
    consulta.order.mockReturnValue(consulta);
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from } }],
    });
  });

  it('pide lo más nuevo primero, con tope, y traduce la fila', async () => {
    consulta.limit.mockResolvedValue({
      data: [
        {
          id_auditoria: 4,
          fecha: '2026-12-10T15:00:00Z',
          accion: 'perfil_crear',
          id_actor: 'u1',
          id_usuario_objetivo: null,
          id_perfil: 3,
          detalle: 'texto suelto',
          resultado: 'ok',
        },
      ],
      error: null,
    });
    const cambios = await TestBed.inject(AdministracionRepository).listarCambios(50);
    expect(from).toHaveBeenCalledWith('auditoria_administracion');
    expect(consulta.order).toHaveBeenCalledWith('fecha', { ascending: false });
    expect(consulta.limit).toHaveBeenCalledWith(50);
    expect(cambios).toEqual([
      expect.objectContaining({ id: 4, idActor: 'u1', idPerfil: 3, detalle: {} }),
    ]);
  });

  it('traduce el rechazo de la base', async () => {
    consulta.limit.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for table', details: '', hint: '' },
    });
    const intento = TestBed.inject(AdministracionRepository).listarCambios(50);
    await expect(intento).rejects.toThrow();
    await expect(intento).rejects.not.toThrow(/permission denied/);
  });
});

describe('AdministracionRepository.listarRegistro', () => {
  const rpc = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
  });

  it('pide el historial con tope y traduce la fila', async () => {
    const fila = { id: 'cambio-1', id_actor: null, sobre: 'X', antes: null, despues: { uf: 1 } };
    rpc.mockResolvedValue({ data: [fila], error: null });
    const cambios = await TestBed.inject(AdministracionRepository).listarRegistro(50);
    expect(rpc).toHaveBeenCalledWith('historial_cambios', { p_limite: 50 });
    expect(cambios).toEqual([
      expect.objectContaining({ id: 'cambio-1', idActor: null, antes: {}, despues: { uf: 1 } }),
    ]);
  });

  it('traduce el rechazo de la base', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });
    const intento = TestBed.inject(AdministracionRepository).listarRegistro(50);
    await expect(intento).rejects.toThrow();
    await expect(intento).rejects.not.toThrow(/permission denied/);
  });
});
