import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  CalendarClock,
  ChevronRight,
  FileText,
  HeartPulse,
  Sun,
  UserRound,
} from 'lucide-angular/src/icons';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';
import {
  seccionesRecordatorios,
  type RecordatorioVista,
} from '../../rules/resumen-recordatorios.rules';

/** Todos los recordatorios por semana. Los propios se marcan aquí; los del sistema abren su pantalla. */
@Component({
  selector: 'app-panel-recordatorios',
  imports: [IconoAccionComponent, LucideAngularModule, PanelLateralComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-panel-lateral
      titulo="Recordatorios"
      [ocupado]="guardando() !== null"
      (cerrar)="cerrar.emit()"
    >
      @if (mensajeError()) {
        <p class="nota nota--error" role="alert">{{ mensajeError() }}</p>
      }
      @for (seccion of secciones(); track seccion.titulo) {
        <h3>{{ seccion.titulo }}</h3>
        <ul>
          @for (fila of seccion.filas; track fila.clave) {
            <li [class.aqui]="fila.fecha === dia()" [attr.data-dia]="fila.fecha">
              @if (fila.idRecordatorio !== null) {
                <label class="fila" [class.listo]="fila.listo">
                  <input
                    type="checkbox"
                    [attr.aria-label]="nombreCasilla(fila)"
                    [checked]="fila.listo"
                    [disabled]="!puedeEditar() || guardando() !== null"
                    (change)="marcar.emit({ id: fila.idRecordatorio, listo: !fila.listo })"
                  />
                  <span
                    >{{ fila.titulo
                    }}<small
                      >{{ fila.cuando }}{{ fila.detalle ? '. ' + fila.detalle : '' }}</small
                    ></span
                  >
                </label>
              } @else {
                <a class="fila" [routerLink]="fila.ruta" [queryParams]="fila.queryParams">
                  <lucide-icon
                    [img]="iconos[fila.tipo] ?? general"
                    [size]="16"
                    aria-hidden="true"
                  />
                  <span
                    >{{ fila.titulo
                    }}<small
                      >{{ fila.cuando }}{{ fila.detalle ? '. ' + fila.detalle : '' }}</small
                    ></span
                  >
                  <lucide-icon [img]="flecha" [size]="16" aria-hidden="true" />
                </a>
              }
            </li>
          }
        </ul>
      } @empty {
        <p class="texto">No hay recordatorios. Los que cree los verán quienes usan el sistema.</p>
      }

      <div pie class="pie">
        @if (puedeEditar()) {
          <button
            type="button"
            class="boton boton--principal"
            data-testid="nuevo-recordatorio"
            [disabled]="guardando() !== null"
            (click)="nuevo.emit()"
          >
            <app-icono-accion de="Nuevo recordatorio" />Nuevo recordatorio
          </button>
        }
      </div>
    </app-panel-lateral>
  `,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-recordatorios.component.css',
  ],
})
export class PanelRecordatoriosComponent {
  readonly hoy = input.required<string>();
  readonly filas = input.required<readonly RecordatorioVista[]>();
  /** Día que se apretó en el calendario: se lleva a la vista. */
  readonly dia = input<string | null>(null);
  readonly puedeEditar = input(false);
  /** Recordatorio que se está guardando. */
  readonly guardando = input<number | null>(null);
  readonly mensajeError = input('');
  readonly marcar = output<{ id: number; listo: boolean }>();
  readonly nuevo = output<void>();
  readonly cerrar = output<void>();

  readonly flecha = ChevronRight;
  readonly general = CalendarClock;
  readonly iconos: Readonly<Partial<Record<string, typeof ChevronRight>>> = {
    Contrato: FileText,
    Finiquito: UserRound,
    Licencia: HeartPulse,
    Vacaciones: Sun,
  };
  readonly nombreCasilla = ({ titulo }: RecordatorioVista): string => `${titulo}, listo`;
  readonly secciones = computed(() => seccionesRecordatorios(this.filas(), this.hoy()));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      const dia = this.dia();
      if (dia) host.querySelector(`[data-dia="${dia}"]`)?.scrollIntoView?.({ block: 'center' });
    });
  }
}
