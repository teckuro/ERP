import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRuntimeConfig } from '../config/runtime-config';
import { AuthService } from '../core/auth/auth.service';
import { demoDisponibleGuard } from '../core/auth/demo-disponible.guard';
import { DemoRepository, ErrorDemo } from '../features/demo/data-access/demo.repository';
import { AbrirDemoPage } from './abrir-demo.page';
import { UsarDemoPage } from './usar-demo.page';

@Component({ template: 'Inicio' })
class PaginaVacia {}

const TOKEN = 'a'.repeat(43);
const repositorio = { solicitar: vi.fn(), abrir: vi.fn(), volver: vi.fn() };
const auth = { ingresarConPase: vi.fn() };
let harness: RouterTestingHarness;

async function usarAmbiente(ambiente: 'dev' | 'prod', sitioUrl?: string): Promise<void> {
  const espia = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify({
        supabaseUrl: 'https://ficticio.supabase.co',
        supabaseAnonKey: 'sb_publishable_ficticia',
        ambiente,
        sitioUrl,
      }),
    ),
  );
  await loadRuntimeConfig();
  espia.mockRestore();
}

async function abrir(url: string): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      { provide: DemoRepository, useValue: repositorio },
      { provide: AuthService, useValue: auth },
      provideRouter([
        { path: 'usar-demo', canActivate: [demoDisponibleGuard], component: UsarDemoPage },
        { path: 'abrir-demo', canActivate: [demoDisponibleGuard], component: AbrirDemoPage },
        { path: '**', component: PaginaVacia },
      ]),
    ],
  });
  harness = await RouterTestingHarness.create();
  await TestBed.inject(Router).navigateByUrl(url);
  await refrescar();
}

async function refrescar(): Promise<void> {
  await harness.fixture.whenStable();
  (harness.fixture as ComponentFixture<unknown>).detectChanges();
}

const raiz = () => harness.routeNativeElement as HTMLElement;
const texto = () => raiz().textContent ?? '';

describe('Demo para clientes', () => {
  beforeEach(async () => {
    repositorio.solicitar.mockReset().mockResolvedValue(null);
    repositorio.abrir.mockReset().mockResolvedValue('pase');
    repositorio.volver.mockReset().mockResolvedValue('pase');
    auth.ingresarConPase.mockReset().mockResolvedValue(undefined);
    await usarAmbiente('dev');
  });

  afterAll(() => usarAmbiente('prod'));

  it('no existe con la base de producción', async () => {
    await usarAmbiente('prod');
    await abrir('/usar-demo');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it.each(['/usar-demo', `/abrir-demo#${TOKEN}`])(
    '%s: «Volver» lleva al sitio real',
    async (url) => {
      await usarAmbiente('dev', 'https://erp.test/');
      await abrir(url);
      expect(raiz().querySelector('.pie a')?.getAttribute('href')).toBe('https://erp.test/');
    },
  );

  it('en otra publicación de prueba, «Volver» sigue en su propio ingreso', async () => {
    await abrir('/usar-demo');
    expect(raiz().querySelector('.pie a')?.getAttribute('href')).toBe('/login');
  });

  describe('pedir', () => {
    async function llenarYEnviar(cambios: Record<string, unknown> = {}): Promise<UsarDemoPage> {
      await abrir('/usar-demo');
      const page = harness.routeDebugElement?.componentInstance as UsarDemoPage;
      page.form.patchValue({
        nombre: 'Ana Pérez',
        empresa: 'Los Aromos',
        correo: 'ana@empresa.test',
        acepta: true,
        ...cambios,
      });
      raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
      await refrescar();
      return page;
    }

    it('marca lo que falta, no envía y quita el error al corregir', async () => {
      const page = await llenarYEnviar({ correo: 'ana@', acepta: false });
      expect(repositorio.solicitar).not.toHaveBeenCalled();
      expect(raiz().querySelectorAll('.campo__error')).toHaveLength(2);

      page.form.patchValue({ correo: 'ana@empresa.test' });
      await refrescar();
      expect(raiz().querySelectorAll('.campo__error')).toHaveLength(1);
    });

    it('sin envío de correo muestra el enlace y el código', async () => {
      repositorio.solicitar.mockResolvedValue({
        enlace: `https://demo.test/abrir-demo#${TOKEN}`,
        codigo: 'ABCD2345',
      });
      await llenarYEnviar();
      expect(texto()).toContain('ABCD-2345');
      expect(raiz().querySelector('a.boton')?.getAttribute('href')).toContain(TOKEN);
    });

    it('con envío de correo pide revisarlo', async () => {
      await llenarYEnviar();
      expect(texto()).toContain('Revise su correo');
      expect(texto()).toContain('ana@empresa.test');
    });

    it('si el correo ya tiene una demo pide el código, sin volver a escribir el correo', async () => {
      repositorio.solicitar.mockRejectedValue(new ErrorDemo('Ya tiene.', false, true));
      const page = await llenarYEnviar();
      expect(texto()).toContain('Volver a mi demo');

      page.formVolver.patchValue({ clave: 'abcd-2345' });
      raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
      await refrescar();
      expect(repositorio.volver).toHaveBeenCalledWith('ana@empresa.test', 'abcd-2345');
      expect(auth.ingresarConPase).toHaveBeenCalledWith('pase');
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('un código incompleto no se envía y uno errado muestra el motivo', async () => {
      repositorio.volver.mockRejectedValue(new ErrorDemo('No coinciden.'));
      await abrir('/usar-demo');
      const page = harness.routeDebugElement?.componentInstance as UsarDemoPage;
      page.mostrarVolver(true);
      for (const codigo of ['ABC', 'ABCD2345']) {
        await refrescar();
        expect(repositorio.volver).not.toHaveBeenCalled();
        page.formVolver.setValue({ correo: 'ana@empresa.test', clave: codigo });
        raiz().querySelector('form')!.dispatchEvent(new Event('submit'));
      }
      await refrescar();
      expect(raiz().querySelectorAll('.campo__error')).toHaveLength(0);
      expect(texto()).toContain('No coinciden.');
      expect(auth.ingresarConPase).not.toHaveBeenCalled();
    });

    it('un rechazo conserva lo escrito', async () => {
      repositorio.solicitar.mockRejectedValue(new ErrorDemo('Hoy no quedan demos.'));
      const page = await llenarYEnviar();
      expect(texto()).toContain('Hoy no quedan demos.');
      expect(page.form.controls.nombre.value).toBe('Ana Pérez');
    });
  });

  describe('abrir', () => {
    async function empezar(): Promise<void> {
      raiz().querySelector<HTMLButtonElement>('button.boton')!.click();
      await refrescar();
    }

    it('espera el clic antes de crear la empresa y luego entra', async () => {
      await abrir(`/abrir-demo#${TOKEN}`);
      expect(repositorio.abrir).not.toHaveBeenCalled();
      await empezar();
      expect(repositorio.abrir).toHaveBeenCalledWith(TOKEN);
      expect(auth.ingresarConPase).toHaveBeenCalledWith('pase');
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('un enlace incompleto ofrece pedir otro', async () => {
      await abrir('/abrir-demo#corto');
      expect(texto()).toContain('Este enlace ya no sirve');
      expect(raiz().querySelector('a[href="/usar-demo"]')).not.toBeNull();
    });

    it('distingue un enlace vencido de una falla pasajera', async () => {
      repositorio.abrir.mockRejectedValueOnce(new ErrorDemo('Sin conexión.'));
      await abrir(`/abrir-demo#${TOKEN}`);
      await empezar();
      expect(texto()).toContain('Sin conexión.');

      repositorio.abrir.mockRejectedValueOnce(new ErrorDemo('Venció.', true));
      await empezar();
      expect(texto()).toContain('Este enlace ya no sirve');
    });
  });
});
