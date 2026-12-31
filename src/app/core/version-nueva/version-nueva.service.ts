import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router } from '@angular/router';

import { esFallaDeCarga, hayVersionNueva } from './version-nueva.rules';

export type MotivoSinAbrir = 'version-nueva' | 'sin-conexion';

/**
 * Avisa cuando una pantalla no abre porque su archivo ya no está. Nunca recarga por su cuenta:
 * la persona puede tener algo escrito.
 */
@Injectable({ providedIn: 'root' })
export class VersionNuevaService {
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly _aviso = signal<MotivoSinAbrir | null>(null);
  /** Con valor, el aviso está a la vista. */
  readonly aviso = this._aviso.asReadonly();
  /** La pantalla que se quiso abrir: al recargar se llega a ella. */
  private destino = '/';
  private intento = 0;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((evento) => {
      if (evento instanceof NavigationError && esFallaDeCarga(evento.error)) {
        this.destino = evento.url;
        void this.avisar();
      } else if (evento instanceof NavigationEnd) {
        this.cerrar();
      }
    });
  }

  cerrar(): void {
    this.intento++;
    this._aviso.set(null);
  }

  /** Sin conexión no recarga: el navegador mostraría su página de error y se perdería todo. */
  async recargar(): Promise<void> {
    const intento = this.intento;
    const pagina = await this.leerPublicada();
    if (intento !== this.intento) return;
    if (pagina === null) this._aviso.set('sin-conexion');
    else this.irA(this.destino);
  }

  protected irA(url: string): void {
    this.documento.defaultView?.location.assign(url);
  }

  private async avisar(): Promise<void> {
    const intento = ++this.intento;
    const pagina = await this.leerPublicada();
    // Mientras se consultaba pudo abrir otra pantalla.
    if (intento !== this.intento) return;
    const arranque = this.documento.querySelector<HTMLScriptElement>('script[src*="main"]');
    this._aviso.set(
      hayVersionNueva(pagina ?? '', arranque?.src ?? null) ? 'version-nueva' : 'sin-conexion',
    );
  }

  private async leerPublicada(): Promise<string | null> {
    try {
      const respuesta = await fetch('/index.html', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      return respuesta.ok ? await respuesta.text() : null;
    } catch {
      return null;
    }
  }
}
