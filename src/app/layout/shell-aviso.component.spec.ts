import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Printer } from 'lucide-angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShellAvisoBotonComponent } from './shell-aviso-boton.component';
import { ShellAvisoFranjaComponent } from './shell-aviso-franja.component';
import {
  FUENTE_NOTIFICACIONES,
  type CargaNotificaciones,
  type ShellNotificacion,
} from './shell-notificaciones';
import { ShellPageContextService, type ShellAviso } from './shell-page-context.service';

const aviso = (extra: Partial<ShellAviso> = {}): ShellAviso => ({
  contexto: 'Diciembre 2026, en revisión',
  titulo: '2 incidencias críticas impiden cerrar la nómina',
  cantidad: 2,
  ...extra,
});

describe('avisos de la cabecera', () => {
  let contexto: ShellPageContextService;
  const cargar = vi.fn<() => Promise<CargaNotificaciones>>();

  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    localStorage.clear();
    cargar.mockReset();
    cargar.mockResolvedValue({ notificaciones: [], avisoFallos: '' });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: FUENTE_NOTIFICACIONES, useValue: { cargar } }],
    });
    contexto = TestBed.inject(ShellPageContextService);
  });

  const publicar = (valor: ShellAviso | null | undefined) =>
    contexto.setContext({ breadcrumbs: [], aviso: valor });

  const notificacion = (id: number, extra: Partial<ShellNotificacion> = {}): ShellNotificacion => ({
    id: String(id),
    tipo: 'Licencia',
    icono: Printer,
    titulo: `Tramitar la licencia ${id}`,
    detalle: 'Tres días hábiles desde que se recibe',
    fecha: '2026-12-28',
    plazo: 'Hoy',
    grupo: 'hoy',
    ruta: '/licencias-medicas',
    queryParams: { licencia: String(id) },
    ...extra,
  });

  async function crearCampana(notificaciones: ShellNotificacion[] = [], avisoFallos = '') {
    cargar.mockResolvedValue({ notificaciones, avisoFallos });
    return montar();
  }

  async function montar() {
    const fixture = TestBed.createComponent(ShellAvisoBotonComponent);
    const el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    const esperar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((listo) => setTimeout(listo));
      fixture.detectChanges();
    };
    await esperar();
    const boton = () => el.querySelector<HTMLButtonElement>('.aviso-btn')!;
    return {
      el,
      esperar,
      boton,
      numero: () => el.querySelector('.aviso-btn__numero')?.textContent ?? null,
      panel: () => el.querySelector<HTMLElement>('.notif'),
      abrir: async () => {
        boton().click();
        await esperar();
      },
    };
  }

  it('aparece aunque la pantalla no publique avisos, y sin pendientes lo dice', async () => {
    publicar(undefined);
    const { boton, numero, panel, abrir } = await crearCampana();
    expect(boton().getAttribute('aria-label')).toBe('Notificaciones');
    expect(numero()).toBeNull();
    await abrir();
    expect(panel()!.textContent).toContain('No hay nada vencido ni por vencer.');
  });

  it('muestra los campos de cada notificación y la abre donde se resuelve', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { el, boton, numero, panel, abrir, esperar } = await crearCampana([
      notificacion(1, { grupo: 'vencida', plazo: 'Hace 6 días', fecha: '2026-12-22' }),
      notificacion(2),
    ]);
    expect(numero()).toBe('2');
    expect(boton().getAttribute('aria-label')).toBe('Notificaciones: 2 pendientes');
    await abrir();
    const fila = el.querySelector<HTMLButtonElement>('.notif__fila--vencida')!;
    for (const texto of [
      'Licencia',
      'Hace 6 días',
      'Tramitar la licencia 1',
      'Tres días hábiles desde que se recibe',
      'Venció el 22-12-2026',
    ]) {
      expect(fila.textContent).toContain(texto);
    }
    expect(el.querySelector('.notif__fila--hoy')!.textContent).toContain('Vence el 28-12-2026');

    fila.click();
    await esperar();
    expect(navegar).toHaveBeenCalledWith(['/licencias-medicas'], {
      queryParams: { licencia: '1' },
    });
    expect(panel()).toBeNull();
  });

  it('con diez o más dice 9+, y muestra cinco por grupo', async () => {
    const { el, numero, panel, abrir } = await crearCampana(
      Array.from({ length: 12 }, (_, i) => notificacion(i)),
    );
    expect(numero()).toBe('9+');
    await abrir();
    expect(el.querySelectorAll('.notif__fila')).toHaveLength(5);
    expect(panel()!.textContent).toContain('y 7 más en Vencimientos');
    expect(panel()!.textContent).toContain('Ver las 12 en Vencimientos');
  });

  it('el aviso de la pantalla va arriba, suma uno y ejecuta su acción', async () => {
    const ejecutar = vi.fn();
    publicar(aviso({ accion: { label: 'Continuar nómina', ejecutar } }));
    const { el, numero, panel, abrir, esperar } = await crearCampana([notificacion(1)]);
    expect(numero()).toBe('2');
    await abrir();
    expect(el.querySelector('.notif__grupo')!.textContent).toContain('En esta pantalla');
    expect(panel()!.textContent).toContain('2 incidencias críticas');
    el.querySelector<HTMLButtonElement>('.notif__accion')!.click();
    await esperar();
    expect(ejecutar).toHaveBeenCalledOnce();
    expect(panel()).toBeNull();
  });

  it('no repite el aviso que ya es una notificación', async () => {
    publicar(aviso({ yaEnCampana: true }));
    const { numero, panel, abrir } = await crearCampana([notificacion(1)]);
    expect(numero()).toBe('1');
    await abrir();
    expect(panel()!.textContent).not.toContain('En esta pantalla');
  });

  it('si no se pudo leer, no dice que está al día y deja reintentar', async () => {
    cargar.mockRejectedValue(new Error('red'));
    const { el, numero, panel, abrir, esperar } = await montar();
    await abrir();
    expect(numero()).toBeNull();
    expect(panel()!.textContent).toContain('No se pudieron leer las notificaciones.');
    expect(panel()!.textContent).not.toContain('No hay nada vencido');
    cargar.mockResolvedValue({ notificaciones: [notificacion(1)], avisoFallos: '' });
    el.querySelector<HTMLButtonElement>('.notif__accion')!.click();
    await esperar();
    expect(numero()).toBe('1');
  });

  it('si falta una fuente, lo dice', async () => {
    const { panel, abrir } = await crearCampana([], 'No se pudo leer: contratos.');
    await abrir();
    expect(panel()!.textContent).toContain('No se pudo leer: contratos.');
    expect(panel()!.textContent).not.toContain('No hay nada vencido');
  });

  it('descarta la respuesta vieja que llega tarde', async () => {
    let soltar!: (valor: CargaNotificaciones) => void;
    cargar.mockReturnValueOnce(new Promise((listo) => (soltar = listo)));
    cargar.mockResolvedValue({ notificaciones: [notificacion(1)], avisoFallos: '' });
    const fixture = TestBed.createComponent(ShellAvisoBotonComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(cargar).toHaveBeenCalledOnce());
    await fixture.componentInstance.cargar();
    soltar({ notificaciones: [], avisoFallos: '' });
    await new Promise((listo) => setTimeout(listo));
    expect(fixture.componentInstance.notificaciones()).toHaveLength(1);
  });

  it('al abrir recibe el foco; con la X y con Escape se cierra y el foco vuelve', async () => {
    const { el, boton, panel, abrir, esperar } = await crearCampana();
    await abrir();
    expect(document.activeElement).toBe(panel());
    el.querySelector<HTMLButtonElement>('.notif__x')!.click();
    await esperar();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(boton());

    await abrir();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await esperar();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(boton());
  });

  it('la franja móvil muestra el aviso; sin aviso no ocupa espacio', () => {
    publicar(aviso());
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.franja__titulo')?.textContent).toBe(aviso().titulo);

    publicar(null);
    fixture.detectChanges();
    expect(el.querySelector('.franja')).toBeNull();
  });

  it('la franja calla lo que la pantalla ya muestra arriba', () => {
    publicar(aviso({ sinFranja: true }));
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.franja')).toBeNull();
  });

  it('con las acciones en la franja, muestra la acción principal y los íconos aunque no haya aviso', () => {
    const ver = vi.fn();
    const principal = vi.fn();
    contexto.setContext({
      breadcrumbs: [],
      pageTitle: 'Diciembre 2026',
      nota: 'Calculada',
      aviso: null,
      accionesEnFranja: true,
      iconos: [{ id: 'detalle', label: 'Ver detalle', icono: Printer, ejecutar: ver }],
      primaryAction: { label: 'Validar nómina', actionId: 'validar' },
    });
    contexto.registerPrimaryActionHandler(principal);
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Diciembre 2026');
    expect(el.textContent).toContain('Calculada');
    el.querySelector<HTMLButtonElement>('[data-testid="franja-accion"]')!.click();
    el.querySelector<HTMLButtonElement>('[title="Ver detalle"]')!.click();
    expect(principal).toHaveBeenCalledOnce();
    expect(ver).toHaveBeenCalledOnce();
  });

  it('la franja móvil no repite el mes que ya está sobre el aviso', () => {
    const mes = { etiqueta: 'Diciembre 2026', anterior: null, siguiente: null };
    const texto = () =>
      (fixture.nativeElement as HTMLElement).querySelector('.franja__contexto')?.textContent;
    contexto.setContext({ breadcrumbs: [], mes, aviso: aviso() });
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    expect(texto()).toBe('En revisión');

    contexto.setContext({ breadcrumbs: [], mes, aviso: aviso({ contexto: 'Diciembre 2026' }) });
    fixture.detectChanges();
    expect(texto()).toBeUndefined();
  });

  it('la franja móvil cambia de mes y muestra los íconos aunque no haya aviso', () => {
    const anterior = vi.fn();
    const ejecutar = vi.fn();
    contexto.setContext({
      breadcrumbs: [],
      mes: { etiqueta: 'Noviembre 2026', anterior, siguiente: null },
      iconos: [{ id: 'imprimir', label: 'Imprimir todas', icono: Printer, ejecutar }],
    });
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = (titulo: string) => el.querySelector<HTMLButtonElement>(`[title="${titulo}"]`)!;

    expect(el.textContent).toContain('Noviembre 2026');
    expect(boton('Mes siguiente').disabled).toBe(true);
    boton('Mes anterior').click();
    boton('Imprimir todas').click();
    expect(anterior).toHaveBeenCalledOnce();
    expect(ejecutar).toHaveBeenCalledOnce();
  });
});
