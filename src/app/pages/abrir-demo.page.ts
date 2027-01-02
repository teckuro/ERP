import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { getSitioHref } from '../config/runtime-config';
import { AuthService } from '../core/auth/auth.service';
import { DemoRepository, ErrorDemo } from '../features/demo/data-access/demo.repository';
import { AccesoMarcoComponent } from './acceso-marco.component';
import { AccesoNotaComponent } from './acceso-nota.component';
import { tokenDeEnlace } from './demo.rules';

/**
 * Llegada desde el enlace de la demo. Pide un clic a propósito: los antivirus de correo abren los
 * enlaces por su cuenta y crearían la demo antes que la persona.
 */
@Component({
  selector: 'app-abrir-demo-page',
  standalone: true,
  imports: [RouterLink, AccesoMarcoComponent, AccesoNotaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './acceso.css',
  template: `
    <app-acceso-marco
      [titulo]="vencido() ? 'Este enlace ya no sirve' : 'Su demo está lista'"
      [anuncio]="abriendo() ? 'Preparando su empresa ficticia…' : ''"
    >
      @if (vencido()) {
        <p class="sub sub--titulo">El enlace venció o está incompleto.</p>
        <a class="boton" routerLink="/usar-demo">Pedir otro enlace</a>
      } @else {
        <p class="sub sub--titulo">
          Verá una empresa con 12 trabajadores ficticios. No ingrese datos de personas reales: todo
          se borra al terminar los 14 días.
        </p>
        @if (mensajeError(); as mensaje) {
          <app-acceso-nota tipo="error" [texto]="mensaje" />
        }
        <button class="boton" type="button" [attr.aria-busy]="abriendo() || null" (click)="abrir()">
          {{ abriendo() ? 'Preparando…' : 'Empezar' }}
        </button>
      }
      <div class="pie">
        <a class="enlace" [href]="salida">Volver</a>
      </div>
    </app-acceso-marco>
  `,
})
export class AbrirDemoPage {
  private readonly auth = inject(AuthService);
  private readonly repositorio = inject(DemoRepository);
  private readonly router = inject(Router);
  private readonly token = tokenDeEnlace(inject(ActivatedRoute).snapshot.fragment);

  protected readonly salida = getSitioHref() ?? '/login';
  readonly abriendo = signal(false);
  readonly mensajeError = signal<string | null>(null);
  readonly vencido = signal(this.token === null);

  async abrir(): Promise<void> {
    if (this.abriendo() || !this.token) return;
    this.abriendo.set(true);
    this.mensajeError.set(null);
    try {
      await this.auth.ingresarConPase(await this.repositorio.abrir(this.token));
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (error: unknown) {
      if (error instanceof ErrorDemo && error.enlaceVencido) this.vencido.set(true);
      else {
        this.mensajeError.set(
          error instanceof Error ? error.message : 'No fue posible abrir la demo.',
        );
      }
    } finally {
      this.abriendo.set(false);
    }
  }
}
