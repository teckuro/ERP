import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type EstadoTono,
} from '../../../../shared/components/ui/data-grid';
import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import type {
  DeclaracionFila,
  EstadoDeclaracionFila,
  PestanaDeclaraciones,
  TipoDeclaracion,
} from '../../models/declaracion-vista.model';
import type { MesSinLiquidaciones } from '../../../liquidaciones-oficiales/presenters/liquidaciones-vista.presenter';
import { NOMBRES_DECLARACION } from '../../presenters/declaraciones-vista.presenter';
import { pestanasDeclaraciones } from '../../rules/pestanas-declaraciones.rules';
import { COLUMNAS_DECLARACION, filtrosDeclaraciones } from './columnas-declaraciones';

const TONOS: Readonly<Record<EstadoDeclaracionFila, EstadoTono>> = {
  corregir: 'pendiente',
  revisar: 'curso',
  listo: 'listo',
};

export interface NominaDelMes {
  id: string;
  etiqueta: string;
}

/** Una declaración del mes: qué se informa por persona y a quién le falta corregir algo. */
@Component({
  selector: 'app-tabla-declaraciones',
  imports: [
    AccionesFilaComponent,
    AvisoInfoComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-declaraciones.component.css',
  templateUrl: './tabla-declaraciones.component.html',
})
export class TablaDeclaracionesComponent {
  readonly tipo = input.required<TipoDeclaracion>();
  readonly filas = input.required<DeclaracionFila[]>();
  /** Texto junto a cada pestaña: «enviado», «vence hoy». */
  readonly notas = input<Readonly<Record<TipoDeclaracion, string>>>({ previred: '', lre: '' });
  readonly cargando = input(false);
  readonly mensajeError = input('');
  /** Por qué el mes no tiene nada que mostrar y a dónde lleva el botón. */
  readonly vacio = input<MesSinLiquidaciones | null>(null);
  /** Nóminas del mes que se ve; el selector aparece solo si hay más de una. */
  readonly nominas = input<readonly NominaDelMes[]>([]);
  readonly idNomina = input<string | null>(null);
  /** Lo que el archivo del mes no trae y conviene saber antes de enviarlo. */
  readonly avisos = input<readonly string[]>([]);

  readonly tipoCambia = output<PestanaDeclaraciones>();
  readonly nominaCambia = output<string>();
  readonly recargar = output<void>();
  readonly seguir = output<void>();
  readonly ver = output<DeclaracionFila>();

  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly tamanos = [10, 20, 30, 50];

  readonly nombre = computed(() => NOMBRES_DECLARACION[this.tipo()]);
  readonly columnas = computed(() => COLUMNAS_DECLARACION[this.tipo()]);
  readonly filtros = computed(() => filtrosDeclaraciones(this.filas()));
  readonly pestanas = computed(() => pestanasDeclaraciones(this.notas()));
  readonly textoVacio = computed(
    () =>
      this.vacio() ?? {
        titulo: 'No hay a quién declarar',
        descripcion: 'La nómina de este mes no tiene liquidaciones.',
      },
  );

  readonly porId = (_: number, fila: DeclaracionFila) => fila.id;

  tono(fila: DeclaracionFila): EstadoTono {
    return TONOS[fila.estado];
  }

  titulo(fila: DeclaracionFila): string {
    if (fila.estado === 'listo') return 'Ver lo que se informa';
    const [primera, ...otras] = fila.correcciones;
    if (!primera) return 'Ver qué falta';
    return `${fila.estado === 'corregir' ? 'Corregir' : 'Revisar'}: ${primera.titulo}${otras.length ? ` y ${otras.length} más` : ''}`;
  }
}
