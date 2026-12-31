import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../../../../core/auth/erp-permisos-remuneraciones.service';
import type { RespuestasUso } from '../../../../core/empresa-uso/uso-empresa.rules';
import { UsoEmpresaStore } from '../../../../core/empresa-uso/uso-empresa.store';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import { AvisoBreveComponent } from '../../../../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { PanelPreguntasEmpresaComponent } from '../../components/panel-preguntas-empresa/panel-preguntas-empresa.component';
import { UsoEmpresaService } from '../../services/uso-empresa.service';

const CLAVE_DESPUES = 'erp.preguntas-empresa.despues';

/**
 * Lee lo que usa la empresa y, si falta, lo pregunta una vez al entrar al Resumen. «Responder
 * después» vale hasta cerrar el navegador. En Parámetros se abre a pedido.
 */
@Component({
  selector: 'app-preguntas-empresa-container',
  imports: [AvisoBreveComponent, PanelPreguntasEmpresaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (abierto()) {
      <app-panel-preguntas-empresa
        [respuestas]="store.respuestas() ?? null"
        [soloLectura]="!puedeEditar()"
        [guardando]="guardando()"
        [mensajeError]="error()"
        (guardar)="guardar($event)"
        (cerrar)="cerrar()"
      />
    }
    <app-aviso-breve [texto]="avisoBreve()" (cerrar)="avisoBreve.set('')" />
  `,
})
export class PreguntasEmpresaContainer {
  readonly store = inject(UsoEmpresaStore);
  private readonly servicio = inject(UsoEmpresaService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly guardando = signal(false);
  readonly error = signal('');
  readonly avisoBreve = signal('');
  private readonly despues = signal(this.leerDespues());

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** La demo de un cliente no edita Parámetros, pero sí dice qué usa su empresa ficticia (USO-02). */
  readonly puedeEditar = computed(
    () =>
      this.permisos.permisosModulos().parametros.editar ||
      Boolean(this.auth.currentUser()?.app_metadata?.['demo_vence']),
  );
  readonly abierto = computed(
    () =>
      this.store.pedido() ||
      (this.store.respuestas() === null &&
        this.puedeEditar() &&
        !this.despues() &&
        this.url().split(/[?#]/)[0] === '/'),
  );

  constructor() {
    // Por id: renovar la sesión del mismo usuario no vuelve a leer.
    const usuario = computed(() => this.auth.currentUser()?.id ?? null);
    effect(() => {
      if (usuario()) untracked(() => void this.servicio.cargar());
    });
  }

  async guardar(respuestas: RespuestasUso): Promise<void> {
    if (this.guardando() || !this.puedeEditar()) return;
    this.guardando.set(true);
    this.error.set('');
    try {
      await this.servicio.guardar(respuestas);
      this.store.pedido.set(false);
      this.avisoBreve.set('Respuestas guardadas');
    } catch (error: unknown) {
      this.error.set(mensajeErrorParaUsuario(error, 'guardar lo que usa la empresa'));
    } finally {
      this.guardando.set(false);
    }
  }

  cerrar(): void {
    if (this.guardando()) return;
    this.error.set('');
    this.store.pedido.set(false);
    if (this.store.respondio()) return;
    this.despues.set(true);
    try {
      sessionStorage.setItem(CLAVE_DESPUES, 'si');
    } catch {
      // Sin almacenamiento, vuelve a preguntar al recargar.
    }
  }

  private leerDespues(): boolean {
    try {
      return sessionStorage.getItem(CLAVE_DESPUES) === 'si';
    } catch {
      return false;
    }
  }
}
