import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import type { NominaParametrosResumen } from '../../../../models/nomina-parametros-resumen.models';
import { NominaParametrosBaseAccesoService } from '../../../../services/nomina-parametros-base-acceso.service';
import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import { NominaMensualV2OverlaysComponent } from './nomina-mensual-v2-overlays.component';

const RESUMEN = { periodo: '2026-06' } as NominaParametrosResumen;

describe('NominaMensualV2OverlaysComponent', () => {
  let fixture: ComponentFixture<NominaMensualV2OverlaysComponent>;
  let orquestador: NominaMensualV2OrquestadorPort;
  let eventos: string[];

  function montar(esAdmin: boolean): void {
    TestBed.configureTestingModule({
      providers: [
        NominaMensualV2OrquestadorPort,
        {
          provide: NominaParametrosBaseAccesoService,
          useValue: {
            resolverPermisos: () => ({
              puedeRecargarBase: esAdmin,
              puedeActualizarBaseEnDiferencias: esAdmin,
            }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NominaMensualV2OverlaysComponent);
    orquestador = TestBed.inject(NominaMensualV2OrquestadorPort);
    eventos = [];
    const cmp = fixture.componentInstance;
    cmp.confirmarMantenerBaseYContinuar.subscribe(() => eventos.push('mantener'));
    cmp.solicitarActualizarBase.subscribe(() => eventos.push('actualizar'));
  }

  async function abrirDiferencias(): Promise<void> {
    orquestador.modalDiferenciasParametrosBase.set({
      resumen: RESUMEN,
      idCalculoPeriodoBase: 7,
      diferencias: [
        { clave: 'uf', etiqueta: 'UF', valorBase: '40000.5', valorActual: '40820.31' },
      ] as never,
    });
    await fixture.whenStable();
  }

  const raiz = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const ventanas = (): number => raiz().querySelectorAll('[role="dialog"]').length;
  const botones = (): string[] =>
    [...raiz().querySelectorAll('.noia-msgbox__action')].map((b) => b.textContent!.trim());
  const cerrarConX = (): void =>
    raiz().querySelector<HTMLButtonElement>('.noia-msgbox__close')!.click();

  describe('sin permiso de administración', () => {
    beforeEach(() => montar(false));

    it('muestra los cambios en la misma ventana, sin botón para abrir otra', async () => {
      await abrirDiferencias();
      expect(raiz().textContent).toContain('UF: antes 40.000,5, ahora 40.820,31');
      expect(botones()).toEqual(['Cancelar', 'Mantener configuración']);
    });

    it('la X cierra: no elige por el usuario ni abre otra ventana', async () => {
      await abrirDiferencias();
      cerrarConX();
      await fixture.whenStable();
      expect(eventos).toEqual([]);
      expect(ventanas()).toBe(0);
    });
  });

  it('administración puede actualizar, y la X tampoco elige', async () => {
    montar(true);
    await abrirDiferencias();
    expect(botones()).toEqual(['Actualizar', 'Mantener configuración']);
    cerrarConX();
    expect(eventos).toEqual([]);
  });

  it('nunca muestra más de una ventana, aunque haya varias pedidas', async () => {
    montar(true);
    await abrirDiferencias();
    orquestador.modalTablaDiferenciasParametrosBase.set({ diferencias: [] });
    orquestador.modalActualizarParametrosBase.set({ resumen: RESUMEN });
    orquestador.modalAvanceParametros.set({ tipo: 'bloqueo' });
    await fixture.whenStable();
    expect(ventanas()).toBe(1);
  });

  it('con datos pendientes los lista completos y la X solo cierra', async () => {
    montar(true);
    const pendientes = Array.from({ length: 10 }, (_, i) => `Dato ${i + 1}: Pendiente`);
    orquestador.modalAvanceParametros.set({ tipo: 'bloqueo', pendientes });
    await fixture.whenStable();
    expect(raiz().querySelectorAll('li').length).toBe(10);
    cerrarConX();
    await fixture.whenStable();
    expect(ventanas()).toBe(0);
  });
});
