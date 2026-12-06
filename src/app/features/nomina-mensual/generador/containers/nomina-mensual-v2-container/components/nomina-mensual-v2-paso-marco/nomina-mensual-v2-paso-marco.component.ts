/**
 * Marco común de los pasos del Generador: una barra compacta (cifras y
 * acciones), avisos opcionales y el contenido, que ocupa el alto restante.
 *
 * Es solo presentación. El título visible lo ponen el shell y el stepper; aquí
 * queda como `h2` para lectores de pantalla.
 *
 * Uso:
 *   <app-nomina-paso-marco titulo="…" tituloId="…" [metricas]="metricas()">
 *     <button pasoAcciones>…</button>
 *     <app-data-grid />
 *   </app-nomina-paso-marco>
 */

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideAngularModule, type LucideIconData } from 'lucide-angular';

export type PasoTono = 'neutro' | 'listo' | 'revisar' | 'bloqueo';

export interface PasoMetrica {
  id: string;
  valor: number | string;
  etiqueta: string;
  tono?: PasoTono;
  /** No se muestra cuando el valor es 0: solo importa si hay algo que atender. */
  ocultarEnCero?: boolean;
}

export interface PasoAviso {
  id: string;
  tono: 'revisar' | 'bloqueo';
  texto: string;
  /** Etiqueta del botón del aviso, p. ej. «Reintentar». */
  accion?: string;
  /** Con ícono, el botón muestra solo el ícono y `accion` queda como title y nombre accesible. */
  accionIcono?: LucideIconData;
}

@Component({
  selector: 'app-nomina-paso-marco',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './nomina-mensual-v2-paso-marco.component.html',
  styleUrl: './nomina-mensual-v2-paso-marco.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2PasoMarcoComponent {
  readonly titulo = input.required<string>();
  readonly tituloId = input.required<string>();
  readonly resumenEtiqueta = input('Resumen del paso');
  readonly metricas = input<readonly PasoMetrica[]>([]);
  readonly avisos = input<readonly PasoAviso[]>([]);
  readonly avisoAccion = output<PasoAviso>();

  readonly metricasVisibles = computed(() =>
    this.metricas().filter((m) => !(m.ocultarEnCero && m.valor === 0)),
  );
}
