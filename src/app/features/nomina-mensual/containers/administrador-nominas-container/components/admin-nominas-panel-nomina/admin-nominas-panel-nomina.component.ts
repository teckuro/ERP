/**
 * Panel lateral de una nómina en el Administrador.
 *
 * Reemplaza los modales «Resumen del cierre» e «Historial administrativo»:
 * el detalle de la fila entra por la derecha en `app-panel-lateral`, como en
 * las demás pantallas. Las acciones poco frecuentes de la fila (rectificar,
 * consultar original, reabrir) viven en el pie del panel.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { formatearClp } from '../../../../../../shared/dominio/moneda';
import {
  EstadoFilaComponent,
  GridPestanasComponent,
  type EstadoTono,
} from '../../../../../../shared/components/ui/data-grid';
import { EstadoVacioComponent } from '../../../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { PanelLateralComponent } from '../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearPeriodo } from '../../../../../../shared/dominio/periodo';
import type {
  EventoAuditoriaNomina,
  NominaPeriodoResumen,
  ResumenValidacionNomina,
} from '../../../../models/nomina-periodo.models';
import type { TotalesRectificacionVista } from '../../../../rules/proceso-mensual-motor-rectificacion.rules';
import { esNominaRectificacion } from '../../../../rules/nomina-rectificacion-ui.rules';
import { prepararComparativaRectificacion } from '../../../../presenters/nomina-rectificacion-ui.presenter';
import {
  estadoNominaToBadge,
  etiquetaMetaNomina,
  formatearActualizadaCompleta,
  formatearRangoLegal,
  siguienteAccionFila,
  type AdminBadgeVariant,
} from '../../utils/admin-nominas-presentacion.util';
import {
  mapearHistorialAdministrativo,
  type FilaHistorialAdministrativo,
} from '../../utils/admin-nominas-auditoria.presenter';
import { IconoAccionComponent } from '../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export type TabPanelNomina = 'resumen' | 'historial';

interface DatoPanelView {
  id: string;
  label: string;
  valor: string;
  destacado?: boolean;
}

interface ObservacionPanelView {
  id: string;
  mensaje: string;
  tono: 'danger' | 'warning';
  icono: string;
}

const TONOS: Readonly<Record<AdminBadgeVariant, EstadoTono>> = {
  neutral: 'neutro',
  info: 'curso',
  success: 'listo',
  warning: 'pendiente',
  danger: 'critico',
};

@Component({
  selector: 'app-admin-nominas-panel-nomina',
  standalone: true,
  imports: [
    IconoAccionComponent,
    EstadoFilaComponent,
    EstadoVacioComponent,
    GridPestanasComponent,
    LucideAngularModule,
    PanelLateralComponent,
  ],
  templateUrl: './admin-nominas-panel-nomina.component.html',
  styleUrls: [
    '../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './admin-nominas-panel-nomina.component.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminNominasPanelNominaComponent {
  readonly nomina = input.required<NominaPeriodoResumen>();
  readonly tab = input<TabPanelNomina>('resumen');

  readonly resumen = input<ResumenValidacionNomina | null>(null);
  readonly cargandoResumen = input(false);
  readonly errorResumen = input<string | null>(null);
  readonly totalesRectificacion = input<TotalesRectificacionVista | null>(null);

  readonly eventos = input<readonly EventoAuditoriaNomina[]>([]);
  readonly cargandoHistorial = input(false);
  readonly errorHistorial = input<string | null>(null);
  readonly resolverUsuario = input<((usuarioId: string | undefined) => string | null) | null>(null);

  readonly etiquetaAbrir = input('Abrir nómina');
  readonly puedeVerLiquidaciones = input(false);
  readonly liquidacionesDeshabilitadas = input(false);
  readonly puedeRectificar = input(false);
  readonly puedeConsultarOriginal = input(false);
  readonly puedeReabrir = input(false);
  readonly puedeEliminar = input(false);

  readonly tabChange = output<TabPanelNomina>();
  readonly cerrar = output<void>();
  readonly reintentar = output<void>();
  readonly abrir = output<void>();
  readonly verLiquidaciones = output<void>();
  readonly rectificar = output<void>();
  readonly consultarOriginal = output<void>();
  readonly reabrir = output<void>();
  readonly eliminar = output<void>();

  readonly tabs: { id: TabPanelNomina; label: string }[] = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'historial', label: 'Historial' },
  ];

  readonly titulo = computed(() => `Nómina ${formatearPeriodo(this.nomina().periodo)}`);
  readonly estado = computed(() => estadoNominaToBadge(this.nomina().estado));
  readonly tono = computed(() => TONOS[this.estado().variant]);
  readonly siguiente = computed(() => siguienteAccionFila(this.nomina()));
  readonly rango = computed(() => {
    const n = this.nomina();
    return formatearRangoLegal(n.fechaInicio, n.fechaFin);
  });
  readonly meta = computed(() => etiquetaMetaNomina(this.nomina()));
  readonly esRectificacion = computed(() => esNominaRectificacion(this.nomina()));

  readonly totales = computed<DatoPanelView[]>(() => {
    const n = this.nomina();
    return [
      { id: 'trabajadores', label: 'Trabajadores', valor: String(n.totalTrabajadores) },
      { id: 'haberes', label: 'Total haberes', valor: formatearClp(n.totalHaberes) },
      { id: 'descuentos', label: 'Total descuentos', valor: formatearClp(n.totalDescuentos) },
      { id: 'liquido', label: 'Líquido a pagar', valor: formatearClp(n.totalLiquido), destacado: true },
    ];
  });

  readonly fechas = computed<DatoPanelView[]>(() => {
    const n = this.nomina();
    const items: DatoPanelView[] = [];
    if (n.fechaPago) items.push({ id: 'pago', label: 'Fecha de pago', valor: formatearFechaIso(n.fechaPago) });
    const evidencia = n.evidenciaCalculo;
    if (evidencia?.versionCalculo) {
      const vigencia = evidencia.calculoVigente === false ? ' (no vigente)' : '';
      items.push({ id: 'version', label: 'Cálculo', valor: `v${evidencia.versionCalculo}${vigencia}` });
    }
    if (evidencia?.calculadoAt) {
      items.push({ id: 'calculado', label: 'Calculada', valor: formatearActualizadaCompleta(evidencia.calculadoAt) });
    }
    if (evidencia?.aprobadoAt) {
      items.push({ id: 'aprobado', label: 'Aprobada', valor: formatearActualizadaCompleta(evidencia.aprobadoAt) });
    }
    if (n.closedAt) items.push({ id: 'cierre', label: 'Cerrada', valor: formatearActualizadaCompleta(n.closedAt) });
    if (n.updatedAt) items.push({ id: 'actualizada', label: 'Última actualización', valor: formatearActualizadaCompleta(n.updatedAt) });
    return items;
  });

  readonly comparativa = computed(() => {
    const totales = this.totalesRectificacion();
    return totales ? prepararComparativaRectificacion(totales) : [];
  });

  readonly observaciones = computed<ObservacionPanelView[]>(() => {
    const r = this.resumen();
    if (!r) return [];
    return [
      ...r.incidenciasCriticas.map((inc) => ({
        id: inc.id,
        mensaje: inc.mensaje,
        tono: 'danger' as const,
        icono: 'circle-alert',
      })),
      ...r.advertencias.map((inc) => ({
        id: inc.id,
        mensaje: inc.mensaje,
        tono: 'warning' as const,
        icono: 'triangle-alert',
      })),
    ];
  });

  readonly historial = computed<FilaHistorialAdministrativo[]>(() =>
    mapearHistorialAdministrativo(this.eventos(), this.resolverUsuario() ?? undefined),
  );
}

function formatearFechaIso(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[3]}-${match[2]}-${match[1]}`;
}
