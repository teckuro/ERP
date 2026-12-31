import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearFecha, formatearFechaHora } from '../../../../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import { formatearPeriodo } from '../../../../../../../shared/dominio/periodo';
import { mapearHistorialAdministrativo } from '../../../../../containers/administrador-nominas-container/utils/admin-nominas-auditoria.presenter';
import {
  estadoNominaToBadge,
  formatearRangoLegal,
  naturalezaNominaToLabel,
  tipoNominaToLabel,
} from '../../../../../containers/administrador-nominas-container/utils/admin-nominas-presentacion.util';
import type {
  EventoAuditoriaNomina,
  NominaPeriodo,
} from '../../../../../models/nomina-periodo.models';
import type { EventoTrazabilidadNomina } from '../../../../models/nomina-trazabilidad.models';
import {
  agruparParametrosGuardados,
  parametrosGuardadosEnEventos,
  type GrupoParametrosGuardados,
} from '../../../../presenters/nomina-parametros-guardados.presenter';
import { registroPorPaso } from '../../../../presenters/nomina-registro-pasos.presenter';
import { NominaParametrosBaseService } from '../../../../services/nomina-parametros-base.service';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** `detalle`: datos e historial de la nómina. `pasos`: quién hizo cada paso. */
export type VistaPanelRegistro = 'detalle' | 'pasos';

/** Panel con los datos de la nómina, su historial y el registro de cada paso. */
@Component({
  selector: 'app-nomina-panel-registro',
  imports: [IconoAccionComponent, PanelLateralComponent],
  templateUrl: './nomina-panel-registro.component.html',
  styleUrl: '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaPanelRegistroComponent {
  readonly vista = input.required<VistaPanelRegistro>();
  readonly nomina = input.required<NominaPeriodo>();
  /** `null` mientras se consulta. */
  readonly auditoria = input<readonly EventoAuditoriaNomina[] | null>(null);
  readonly error = input<string | null>(null);
  readonly trazabilidad = input<readonly EventoTrazabilidadNomina[]>([]);
  /** Cálculo donde quedaron guardados los parámetros; `null` si aún no se confirman. */
  readonly idParametros = input<number | null>(null);
  readonly reintentar = output<void>();
  readonly cerrar = output<void>();

  private readonly parametrosBase = inject(NominaParametrosBaseService);

  readonly viendoParametros = signal(false);
  readonly errorParametros = signal<string | null>(null);
  readonly gruposParametros = signal<GrupoParametrosGuardados[] | null>(null);

  readonly titulo = computed(() =>
    this.viendoParametros()
      ? 'Parámetros guardados'
      : this.vista() === 'pasos'
        ? 'Quién hizo cada paso'
        : 'Detalle de la nómina',
  );
  readonly subtitulo = computed(
    () => `${formatearPeriodo(this.nomina().periodo)}, ${this.nomina().empresaNombre}`,
  );
  readonly historial = computed(() => mapearHistorialAdministrativo(this.auditoria() ?? []));
  readonly pasos = computed(() =>
    registroPorPaso(this.auditoria() ?? [], this.historial(), this.trazabilidad()),
  );

  readonly datos = computed(() => {
    const n = this.nomina();
    const calculo = n.evidenciaCalculo;
    return [
      ['Estado', estadoNominaToBadge(n.estado).label],
      [
        'Tipo',
        `${naturalezaNominaToLabel(n.naturaleza)}, ${tipoNominaToLabel(n.tipo).toLowerCase()}`,
      ],
      ['Fechas', formatearRangoLegal(n.fechaInicio, n.fechaFin)],
      ['Fecha de pago', n.fechaPago ? formatearFecha(n.fechaPago) : 'Sin definir'],
      ['Personas', String(n.trabajadorIds.length)],
      ['Haberes', formatearClp(n.totalHaberes)],
      ['Descuentos', formatearClp(n.totalDescuentos)],
      ...(calculo?.versionCalculo
        ? [
            [
              'Cálculo',
              `Versión ${calculo.versionCalculo}${calculo.calculoVigente ? '' : ', no vigente'}` +
                (calculo.calculadoAt ? `, ${formatearFechaHora(calculo.calculadoAt)}` : ''),
            ],
          ]
        : []),
    ].map(([etiqueta, valor]) => ({ etiqueta, valor }));
  });
  readonly liquido = computed(() => formatearClp(this.nomina().totalLiquido));

  async verParametros(): Promise<void> {
    this.viendoParametros.set(true);
    this.errorParametros.set(null);
    const enEventos = parametrosGuardadosEnEventos(this.trazabilidad());
    if (enEventos.length > 0) {
      this.gruposParametros.set(agruparParametrosGuardados(enEventos));
      return;
    }
    const id = this.idParametros();
    if (id === null) return;
    this.gruposParametros.set(null);
    try {
      this.gruposParametros.set(
        agruparParametrosGuardados(
          await this.parametrosBase.construirDetalleValoresParametrosBase(id),
        ),
      );
    } catch {
      this.errorParametros.set(
        'No fue posible cargar los valores guardados. Vuelva e inténtelo de nuevo.',
      );
    }
  }
}
