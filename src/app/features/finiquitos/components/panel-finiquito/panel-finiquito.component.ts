import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { Comprobaciones, Finiquito } from '../../models/finiquito.model';
import {
  avisoUfDe,
  camino,
  comprobacionesDe,
  contratoCambio,
  documentoFiniquito,
  enProceso,
  esFallecimiento,
  plazoDe,
  textoCausal,
  textoEstado,
  type EmpresaDocumento,
  type LineaHistorial,
} from '../../presenters/finiquitos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export type PestanaFiniquito = 'calculo' | 'documento' | 'historial';
type Confirmacion = 'faltan' | 'aprobar' | 'eliminar' | 'devolver' | 'anular';

/** Un finiquito: cálculo, documento, historial y lo que sigue según su estado. */
@Component({
  selector: 'app-panel-finiquito',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    FormsModule,
    GridPestanasComponent,
    MessageBoxComponent,
    PanelLateralComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-finiquitos.css',
  ],
  templateUrl: './panel-finiquito.component.html',
})
export class PanelFiniquitoComponent {
  readonly finiquito = input.required<Finiquito>();
  readonly historial = input<readonly LineaHistorial[] | null>(null);
  readonly errorHistorial = input('');
  readonly empresa = input<EmpresaDocumento | null>(null);
  readonly errorEmpresa = input('');
  readonly hoy = input.required<string>();
  readonly puedeEditar = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly comprobar = output<Comprobaciones>();
  readonly aprobar = output<void>();
  readonly editar = output<void>();
  readonly eliminar = output<void>();
  readonly devolver = output<void>();
  readonly firmar = output<void>();
  readonly pagar = output<void>();
  readonly anular = output<string>();
  readonly imprimir = output<void>();
  readonly cerrar = output<void>();

  private readonly id = computed(() => this.finiquito().id);
  readonly pestana = linkedSignal<number, PestanaFiniquito>({
    source: this.id,
    computation: () => 'calculo',
  });
  readonly confirmando = signal<Confirmacion | null>(null);
  readonly motivo = linkedSignal({ source: this.id, computation: () => '' });
  readonly errorMotivo = linkedSignal({ source: this.id, computation: () => '' });

  readonly pestanas: GridPestana<PestanaFiniquito>[] = [
    { id: 'calculo', label: 'Cálculo' },
    { id: 'documento', label: 'Documento' },
    { id: 'historial', label: 'Historial' },
  ];
  readonly clp = formatearClp;
  readonly fecha = formatearFecha;
  readonly subtitulo = computed(() => textoCausal(this.finiquito().causal));
  readonly estado = computed(() => textoEstado(this.finiquito()));
  readonly pasos = computed(() => camino(this.finiquito().estado, this.finiquito().causal));
  readonly fallecimiento = computed(() => esFallecimiento(this.finiquito().causal));
  readonly cambiado = computed(() => contratoCambio(this.finiquito()));
  readonly avisoUf = computed(() => avisoUfDe(this.finiquito()));
  readonly plazo = computed(() => plazoDe(this.finiquito(), this.hoy()));
  readonly pendiente = computed(() => enProceso(this.finiquito().estado));
  /** Aún no termina el contrato: no se puede firmar ni pagar. */
  readonly futuro = computed(() => this.finiquito().termino > this.hoy());
  readonly comprobaciones = computed(() => comprobacionesDe(this.finiquito()));
  private readonly faltantes = computed(() => this.comprobaciones().filter((c) => !c.marcada));
  readonly documento = computed(() => {
    const empresa = this.empresa();
    return empresa ? documentoFiniquito(this.finiquito(), empresa) : null;
  });
  readonly confirmacion = computed(() => {
    const finiquito = this.finiquito();
    const nombre = finiquito.trabajador.nombre;
    switch (this.confirmando()) {
      case 'faltan': {
        const n = this.faltantes().length;
        return {
          titulo: `Falta marcar ${n} ${n === 1 ? 'comprobación' : 'comprobaciones'}`,
          mensaje: this.faltantes()
            .map((c) => `${c.texto}.`)
            .join(' '),
          boton: 'Entendido',
        };
      }
      case 'aprobar':
        return {
          titulo: `Aprobar el finiquito de ${nombre}`,
          mensaje:
            `Por ${formatearClp(finiquito.total)}. Se anota en su contrato el término del ` +
            `${formatearFecha(finiquito.termino)}.`,
          boton: 'Aprobar',
        };
      case 'eliminar':
        return {
          titulo: `¿Eliminar el finiquito de ${nombre}?`,
          mensaje: 'Su contrato seguirá como está.',
          boton: 'Eliminar',
        };
      case 'devolver':
        return {
          titulo: '¿Volver a revisión?',
          mensaje: 'Se quita del contrato el término anotado al aprobar.',
          boton: 'Volver a revisión',
        };
      case 'anular':
        return {
          titulo: `Anular el finiquito de ${nombre}`,
          mensaje: 'Queda registrado el motivo y se quita del contrato el término anotado.',
          boton: 'Anular',
        };
      default:
        return null;
    }
  });

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(null);
    });
  }

  marcar(clave: keyof Comprobaciones, marcada: boolean): void {
    const { avisoEnviado, cotizacionesPagadas, alimentosRevisado } = this.finiquito();
    this.comprobar.emit({
      avisoEnviado,
      cotizacionesPagadas,
      alimentosRevisado,
      [clave]: marcada,
    });
  }

  pedirAprobacion(): void {
    this.confirmando.set(this.faltantes().length ? 'faltan' : 'aprobar');
  }

  preguntar(accion: Confirmacion): void {
    this.errorMotivo.set('');
    this.confirmando.set(accion);
  }

  confirmar(): void {
    if (this.guardando()) return;
    const accion = this.confirmando();
    if (accion === 'anular') {
      const motivo = this.motivo().trim();
      if (!motivo) {
        this.errorMotivo.set('Escriba el motivo.');
        return;
      }
      this.anular.emit(motivo);
    }
    this.confirmando.set(null);
    if (accion === 'aprobar') this.aprobar.emit();
    if (accion === 'eliminar') this.eliminar.emit();
    if (accion === 'devolver') this.devolver.emit();
  }
}
