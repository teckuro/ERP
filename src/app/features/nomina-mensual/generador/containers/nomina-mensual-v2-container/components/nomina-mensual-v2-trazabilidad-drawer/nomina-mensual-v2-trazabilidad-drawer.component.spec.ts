import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { importProvidersFrom, signal } from '@angular/core';
import { LucideAngularModule, Info, ShieldCheck, UserRound, X } from 'lucide-angular';
import { beforeEach, describe, expect, it, afterEach } from 'vitest';

import { NominaMensualV2OrquestadorPort } from '../../facade/nomina-mensual-v2-orquestador.port';
import { NominaMensualV2TrazabilidadDrawerComponent } from './nomina-mensual-v2-trazabilidad-drawer.component';

describe('NominaMensualV2TrazabilidadDrawerComponent (NOIA-NMV2-REPAIR-12)', () => {
  let drawerAbierto: ReturnType<typeof signal<boolean>>;
  let pasoModal: ReturnType<typeof signal<string | null>>;
  let tipoModal: ReturnType<typeof signal<string | null>>;

  beforeEach(() => {
    drawerAbierto = signal(true);
    pasoModal = signal<string | null>(null);
    tipoModal = signal<string | null>(null);

    TestBed.configureTestingModule({
      imports: [NominaMensualV2TrazabilidadDrawerComponent],
      providers: [
        importProvidersFrom(LucideAngularModule.pick({ Info, ShieldCheck, UserRound, X })),
        {
          provide: NominaMensualV2OrquestadorPort,
          useValue: {
            trazabilidadDrawerAbierto: drawerAbierto,
            eventosTrazabilidad: signal([
              {
                idEvento: 'e1',
                paso: 'dotacion',
                descripcion: 'Dotación confirmada',
                usuarioNombre: 'Ana',
                fechaEvento: '2026-06-30T10:00:00Z',
                periodo: '2026-06',
                tipoEvento: 'EMPLEADOS_VALIDADOS',
                integridad: { estadoIntegridad: 'registrado' },
              },
              {
                idEvento: 'e2',
                paso: 'parameters',
                descripcion: 'Base de parámetros guardada',
                usuarioNombre: 'Ana',
                fechaEvento: '2026-06-29T10:00:00Z',
                periodo: '2026-06',
                tipoEvento: 'PARAMETROS_VALIDADOS',
                integridad: { estadoIntegridad: 'invalidado' },
              },
            ]),
            cerrarTrazabilidadCompleta: () => drawerAbierto.set(false),
            trazabilidadPasoActivo: pasoModal,
            abrirTrazabilidadPaso: (paso: string, tipo: string) => {
              pasoModal.set(paso);
              tipoModal.set(tipo);
            },
          },
        },
      ],
    });
  });

  afterEach(() => {
    document.body.classList.remove('nmv2-trazabilidad-scroll-lock');
  });

  it('bloquea scroll del body mientras el drawer está abierto', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();
    expect(document.body.classList.contains('nmv2-trazabilidad-scroll-lock')).toBe(true);

    drawerAbierto.set(false);
    fixture.detectChanges();
    expect(document.body.classList.contains('nmv2-trazabilidad-scroll-lock')).toBe(false);
  });

  it('agrupa las acciones por paso en el orden del flujo, sin botones repetidos por acción', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();
    const nativo = fixture.nativeElement as HTMLElement;

    const grupos = Array.from(nativo.querySelectorAll('.nmv2-traz__grupo-head strong')).map((el) => el.textContent?.trim());
    expect(grupos).toEqual(['Parámetros', 'Dotación']);
    expect(nativo.querySelectorAll('.nmv2-traz__icono')).toHaveLength(4);
    expect(nativo.querySelector('.nmv2-traz__evento--invalido')?.textContent).toContain('Invalidado');
  });

  it('el filtro por paso deja solo ese grupo', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();
    const nativo = fixture.nativeElement as HTMLElement;

    const filtro = Array.from(nativo.querySelectorAll<HTMLButtonElement>('.nmv2-traz__filtro'))
      .find((boton) => boton.textContent?.trim() === 'Dotación')!;
    filtro.click();
    fixture.detectChanges();

    expect(nativo.querySelectorAll('.nmv2-traz__grupo')).toHaveLength(1);
    expect(filtro.getAttribute('aria-pressed')).toBe('true');
  });

  it('el ícono de responsable abre el detalle del paso sin cerrar el panel', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();

    const botones = fixture.debugElement.queryAll(By.css('.nmv2-traz__icono'));
    (botones[2].nativeElement as HTMLButtonElement).click();

    expect(pasoModal()).toBe('dotacion');
    expect(tipoModal()).toBe('owner');
    expect(drawerAbierto()).toBe(true);
  });

  it('Escape con el detalle abierto no cierra el panel', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();
    pasoModal.set('dotacion');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawerAbierto()).toBe(true);

    pasoModal.set(null);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(drawerAbierto()).toBe(false);
  });

  it('Escape ya atendido por otro modal no cierra el panel', () => {
    const fixture = TestBed.createComponent(NominaMensualV2TrazabilidadDrawerComponent);
    fixture.detectChanges();
    const evento = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    evento.preventDefault();

    fixture.componentInstance.cerrarConEscape(evento);
    expect(drawerAbierto()).toBe(true);
  });
});
