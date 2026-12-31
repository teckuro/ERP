import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type EstadoTono,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type {
  EstadoParametroFila,
  ParametroFila,
  PestanaParametros,
} from '../../models/parametros-vista.model';
import { FILA_USO, TEXTOS_ESTADO_PARAMETRO } from '../../presenters/parametros-vista.presenter';
import { NOMBRES_PESTANA } from '../../rules/parametros-completitud.rules';
import { columnasParametros } from './columnas-parametros';

const TONOS: Readonly<Record<EstadoParametroFila, EstadoTono>> = {
  confirmar: 'pendiente',
  falta: 'pendiente',
  cambio: 'curso',
  igual: 'neutro',
  vigente: 'neutro',
};

/** Los parámetros del mes por tema, junto al valor del mes anterior. */
@Component({
  selector: 'app-tabla-parametros',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-parametros.component.css',
  templateUrl: './tabla-parametros.component.html',
})
export class TablaParametrosComponent {
  readonly periodo = input.required<string>();
  /** Las de todas las pestañas. */
  readonly filas = input.required<readonly ParametroFila[]>();
  readonly pestana = input<PestanaParametros>('empresa');
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);

  readonly pestanaCambia = output<PestanaParametros>();
  readonly recargar = output<void>();
  readonly abrirEmpresa = output<void>();
  readonly abrirPreguntas = output<void>();

  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly tamanos = [25, 50];

  readonly mes = computed(() => formatearPeriodo(this.periodo()).toLowerCase());
  readonly columnas = computed(() => columnasParametros(this.pestana(), this.periodo()));
  readonly visibles = computed(() =>
    this.filas().filter((fila) => fila.pestana === this.pestana()),
  );
  readonly pestanas = computed((): GridPestana<PestanaParametros>[] =>
    (Object.keys(NOMBRES_PESTANA) as PestanaParametros[]).map((id) => ({
      id,
      label: NOMBRES_PESTANA[id],
      count: this.filas().filter((fila) => fila.pestana === id).length,
    })),
  );
  readonly vacio = computed(() =>
    this.filas().length
      ? {
          titulo: `No hay datos de ${NOMBRES_PESTANA[this.pestana()].toLowerCase()} en ${this.mes()}`,
          descripcion: 'Se cargan desde Previred y el Servicio de Impuestos Internos.',
        }
      : {
          titulo: `Faltan los datos oficiales de ${this.mes()}`,
          descripcion: 'Se cargan desde Previred y el Servicio de Impuestos Internos.',
        },
  );

  readonly porId = (_: number, fila: ParametroFila) => fila.id;

  titulo({ nombre }: ParametroFila): string {
    const que = nombre === FILA_USO ? 'lo que usa la empresa' : 'los datos de la empresa';
    return `${this.puedeEditar() ? 'Cambiar' : 'Ver'} ${que}`;
  }

  abrir({ nombre }: ParametroFila): void {
    (nombre === FILA_USO ? this.abrirPreguntas : this.abrirEmpresa).emit();
  }

  texto(fila: ParametroFila): string {
    return TEXTOS_ESTADO_PARAMETRO[fila.estado];
  }

  tono(fila: ParametroFila): EstadoTono {
    return TONOS[fila.estado];
  }
}
