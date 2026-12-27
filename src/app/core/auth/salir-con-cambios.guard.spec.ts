import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service';
import { salirConCambiosGuard } from './salir-con-cambios.guard';

const usuario = signal<object | null>(null);
const cierreAjeno = signal(false);
const puedeSalir = vi.fn(() => false);
const RUTA = {} as ActivatedRouteSnapshot;
const ESTADO = {} as RouterStateSnapshot;

const salir = () =>
  TestBed.runInInjectionContext(() =>
    salirConCambiosGuard<object>(puedeSalir)({}, RUTA, ESTADO, ESTADO),
  );

describe('salirConCambiosGuard', () => {
  beforeEach(() => {
    usuario.set({ id: 'u1' });
    cierreAjeno.set(false);
    puedeSalir.mockClear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: usuario, cierreEnOtraPestana: cierreAjeno },
        },
      ],
    });
  });

  it('con la sesión abierta decide la pantalla', () => {
    expect(salir()).toBe(false);
    expect(puedeSalir).toHaveBeenCalledTimes(1);
  });

  it('con la sesión cerrada deja salir sin preguntar', () => {
    usuario.set(null);
    expect(salir()).toBe(true);
    expect(puedeSalir).not.toHaveBeenCalled();
  });

  it('si entró otra persona deja salir sin preguntar', () => {
    cierreAjeno.set(true);
    expect(salir()).toBe(true);
    expect(puedeSalir).not.toHaveBeenCalled();
  });
});
