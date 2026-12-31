import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { mensajeErrorParaUsuario } from '../../../../core/errors/erp-supabase-user-message';
import {
  detallePersona,
  diasTexto,
  filasSaldo,
  hoyEnSantiago,
  type DetallePersona,
} from '../../../vacaciones/presenters/vacaciones-vista.presenter';
import { VacacionesService } from '../../../vacaciones/services/vacaciones.service';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

interface VistaVacaciones {
  saldo: string;
  proxima: string;
  detalle: DetallePersona;
}

/** Vacaciones de un contrato dentro de la ficha, solo de lectura. */
@Component({
  selector: 'app-ficha-vacaciones',
  imports: [IconoAccionComponent, AvisoInfoComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  template: `
    @if (cargando()) {
      <p class="texto" role="status">Cargando las vacaciones…</p>
    } @else if (mensajeError()) {
      <div role="alert">
        <p class="nota nota--error">{{ mensajeError() }}</p>
        <button type="button" class="boton" (click)="cargar()">
          <app-icono-accion de="Reintentar" />Reintentar
        </button>
      </div>
    } @else if (vista(); as ficha) {
      @if (ficha.detalle.sobreMaximo) {
        <section class="bloque">
          <span class="marca">Tiene más de dos períodos acumulados</span>
        </section>
      }
      @if (ficha.detalle.faltaSaldo) {
        <section class="bloque">
          <p class="con-info">
            <span class="marca">Falta su saldo de partida</span>
            <app-aviso-info
              [avisos]="[
                'Se cuentan todos los días desde su ingreso. Indique en Vacaciones cuántos días le quedaban al empezar a usar el ERP.',
              ]"
              etiqueta="Qué hacer con el saldo de partida"
            />
          </p>
        </section>
      }
      <section class="bloque">
        <h3>Saldo de hoy</h3>
        <p class="texto" data-testid="ficha-vacaciones-saldo">{{ ficha.saldo }} días hábiles</p>
      </section>
      <section class="bloque">
        <h3 class="titulo-info">
          Cómo se forma
          @if (ficha.detalle.avisoIngreso) {
            <app-aviso-info
              [avisos]="[ficha.detalle.avisoIngreso]"
              etiqueta="Revise la fecha de ingreso"
            />
          }
        </h3>
        <dl>
          @for (linea of ficha.detalle.lineas; track linea.nombre) {
            <div class="par" [class.par--total]="linea.total">
              <dt>
                {{ linea.nombre }}
                @if (linea.detalle) {
                  <small>{{ linea.detalle }}</small>
                }
              </dt>
              <dd class="sin-cortar">{{ linea.valor }}</dd>
            </div>
          }
        </dl>
      </section>
      <section class="bloque">
        <h3>Próximas vacaciones</h3>
        <p class="texto">{{ ficha.proxima }}</p>
      </section>
      <section class="bloque">
        <h3>Sus solicitudes</h3>
        @if (ficha.detalle.solicitudes.length) {
          <ul>
            @for (solicitud of ficha.detalle.solicitudes; track solicitud.id) {
              <li class="par">
                <span>
                  {{ solicitud.fechas }}
                  <small>{{ solicitud.estado }}</small>
                </span>
                <span class="sin-cortar">{{ solicitud.dias }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="texto">No tiene solicitudes registradas.</p>
        }
      </section>
      <a
        class="enlace"
        [routerLink]="['/empleados', idPersona(), 'vacaciones']"
        [queryParams]="{ contrato: idContrato() }"
      >
        <app-icono-accion de="Ver en Vacaciones" />
        Ver en Vacaciones
      </a>
    } @else {
      <p class="texto">
        No hay vacaciones que mostrar. Vacaciones considera solo a personas activas con un contrato
        de trabajo vigente.
      </p>
    }
  `,
})
export class FichaVacacionesContainer implements OnInit {
  private readonly servicio = inject(VacacionesService);

  readonly idPersona = input.required<number>();
  readonly idContrato = input.required<number>();

  readonly vista = signal<VistaVacaciones | null>(null);
  readonly cargando = signal(true);
  readonly mensajeError = signal('');

  ngOnInit(): Promise<void> {
    return this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.mensajeError.set('');
    try {
      const hoy = hoyEnSantiago(new Date());
      const { personas, solicitudes } = await this.servicio.cargarPersona(this.idContrato());
      const persona = personas.find((p) => p.idContrato === this.idContrato());
      if (!persona) {
        this.vista.set(null);
        return;
      }
      const [fila] = filasSaldo([persona], solicitudes, hoy);
      this.vista.set({
        saldo: diasTexto(fila.saldo),
        proxima: fila.proxima === '—' ? 'No tiene vacaciones programadas.' : fila.proxima,
        detalle: detallePersona(persona, solicitudes, hoy),
      });
    } catch (error: unknown) {
      this.mensajeError.set(mensajeErrorParaUsuario(error, 'cargar las vacaciones'));
    } finally {
      this.cargando.set(false);
    }
  }
}
