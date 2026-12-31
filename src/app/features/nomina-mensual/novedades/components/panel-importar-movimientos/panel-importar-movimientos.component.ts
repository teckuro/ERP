import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { PanelLateralComponent } from '../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearClp } from '../../../../../shared/dominio/moneda';
import {
  analizarImportacion,
  COLUMNAS_IMPORTACION,
  type AnalisisImportacion,
  type FilaImportable,
  type FuentesImportacion,
} from '../../rules/movimientos-importacion.rules';
import { descargarCsv } from '../../../../../shared/dominio/csv';
import { ErrorPlanilla, leerPlanilla } from '../../utils/leer-planilla.util';
import { IconoAccionComponent } from '../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const MAXIMO_A_LA_VISTA = 50;

/** Trae movimientos desde una planilla y muestra qué está mal antes de guardar. */
@Component({
  selector: 'app-panel-importar-movimientos',
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  templateUrl: './panel-importar-movimientos.component.html',
})
export class PanelImportarMovimientosComponent {
  readonly fuentes = input.required<FuentesImportacion>();
  readonly guardando = input(false);
  /** Lo que no se pudo guardar en el último intento. */
  readonly mensajeError = input('');
  readonly importar = output<readonly FilaImportable[]>();
  readonly cerrar = output<void>();

  readonly columnas: readonly { nombre: string; ayuda: string }[] = [
    { nombre: COLUMNAS_IMPORTACION[0], ayuda: '' },
    { nombre: COLUMNAS_IMPORTACION[1], ayuda: 'Con el mismo nombre que en Conceptos' },
    { nombre: COLUMNAS_IMPORTACION[2], ayuda: 'En pesos, sin decimales' },
  ];
  readonly archivo = signal('');
  readonly leyendo = signal(false);
  readonly errorArchivo = signal('');
  private readonly celdas = signal<string[][] | null>(null);

  /** Se revisa contra lo que hay ahora: tras importar una parte, lo guardado sale de la lista. */
  readonly analisis = computed((): AnalisisImportacion | null => {
    const celdas = this.celdas();
    return celdas ? analizarImportacion(celdas, this.fuentes()) : null;
  });
  readonly error = computed(() => this.errorArchivo() || this.analisis()?.error || '');
  readonly listas = computed(() => this.analisis()?.listas ?? []);
  readonly conProblema = computed(() => this.analisis()?.conProblema ?? []);
  readonly listasVisibles = computed(() => this.listas().slice(0, MAXIMO_A_LA_VISTA));
  readonly problemasVisibles = computed(() => this.conProblema().slice(0, MAXIMO_A_LA_VISTA));
  readonly etiquetaImportar = computed(() => {
    if (this.guardando()) return 'Importando…';
    const cuantas = this.listas().length;
    return `Importar ${cuantas} ${cuantas === 1 ? 'movimiento' : 'movimientos'}`;
  });

  readonly formatearClp = formatearClp;

  async elegir(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    // Permite volver a elegir el mismo archivo después de corregirlo.
    campo.value = '';
    if (!archivo) return;
    this.archivo.set(archivo.name);
    this.errorArchivo.set('');
    this.celdas.set(null);
    this.leyendo.set(true);
    try {
      this.celdas.set(await leerPlanilla(archivo));
    } catch (error: unknown) {
      this.errorArchivo.set(
        error instanceof ErrorPlanilla
          ? error.message
          : 'No se pudo leer el archivo. Ciérrelo si lo tiene abierto e intente otra vez.',
      );
    } finally {
      this.leyendo.set(false);
    }
  }

  descargarPlanilla(): void {
    descargarCsv('planilla-movimientos.csv', [[...COLUMNAS_IMPORTACION]]);
  }
}
