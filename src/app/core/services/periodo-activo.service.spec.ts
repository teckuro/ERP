import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CLAVE_PERIODO_TRABAJO, PeriodoActivoService } from './periodo-activo.service';

describe('PeriodoActivoService (F3)', () => {
  beforeEach(() => {
    localStorage.removeItem(CLAVE_PERIODO_TRABAJO);
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    localStorage.removeItem(CLAVE_PERIODO_TRABAJO);
  });

  it('sin valor guardado parte en el mes actual', () => {
    const hoy = new Date();
    const esperado = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe(esperado);
  });

  it('recuerda el período elegido entre recargas', () => {
    TestBed.inject(PeriodoActivoService).setPeriodoYm('2026-03');
    expect(localStorage.getItem(CLAVE_PERIODO_TRABAJO)).toBe('2026-03');

    TestBed.resetTestingModule();
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).toBe('2026-03');
  });

  it('ignora un valor guardado inválido', () => {
    localStorage.setItem(CLAVE_PERIODO_TRABAJO, '2026-13');
    expect(TestBed.inject(PeriodoActivoService).periodoYm()).not.toBe('2026-13');
  });

  it('no guarda un período mal formado', () => {
    const service = TestBed.inject(PeriodoActivoService);
    service.setPeriodoYm('marzo');
    expect(localStorage.getItem(CLAVE_PERIODO_TRABAJO)).toBeNull();
  });
});
