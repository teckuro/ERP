import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AvisoInfoComponent } from '../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { CcafEntidad, OrganismoLey16744 } from '../../models/parametro-general.model';
import { SIN_CAJA, type DatosEmpresaMes } from '../../models/parametros-vista.model';
import { nombreCaja, nombreMutual, tasa } from '../../presenters/parametros-vista.presenter';
import { leerTasa, validarDatosEmpresa } from '../../rules/datos-empresa.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo que define la empresa para el mes: caja, mutual, ausencias y gratificación. */
@Component({
  selector: 'app-panel-datos-empresa',
  imports: [IconoAccionComponent, AvisoInfoComponent, FormsModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-datos-empresa.component.css',
  ],
  templateUrl: './panel-datos-empresa.component.html',
})
export class PanelDatosEmpresaComponent {
  readonly periodo = input.required<string>();
  readonly datos = input.required<DatosEmpresaMes>();
  readonly cajas = input<readonly CcafEntidad[]>([]);
  readonly mutuales = input<readonly OrganismoLey16744[]>([]);
  /** Cotización básica de la Ley 16.744 del mes. */
  readonly tasaBasica = input<number | null>(null);
  readonly confirmado = input(false);
  /** Mes del que vienen los datos propuestos. */
  readonly vienenDe = input<string | null>(null);
  readonly soloLectura = input(false);
  /** La mutual, su tasa y las ausencias se guardan en la ficha de la empresa. */
  readonly puedeEditarEmpresa = input(true);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly confirmar = output<DatosEmpresaMes>();
  readonly cerrar = output<void>();

  readonly sinCaja = SIN_CAJA;
  readonly caja = linkedSignal(() => this.datos().caja);
  readonly idMutual = linkedSignal(() => this.datos().idMutual);
  private readonly tasaInicial = computed(() =>
    String(this.datos().tasaAdicional).replace('.', ','),
  );
  readonly tasa = linkedSignal(() => this.tasaInicial());
  readonly ausencias = linkedSignal(() => this.datos().ausencias);
  readonly gratificacion = linkedSignal(() => this.datos().gratificacion);
  readonly intentado = signal(false);
  readonly conCambios = computed(() => {
    const datos = this.datos();
    return (
      !this.soloLectura() &&
      (this.caja() !== datos.caja ||
        this.idMutual() !== datos.idMutual ||
        this.tasa() !== this.tasaInicial() ||
        this.ausencias() !== datos.ausencias ||
        this.gratificacion() !== datos.gratificacion)
    );
  });

  readonly opcionesCaja = computed(() =>
    this.cajas()
      .filter((caja) => caja.vigente || caja.idCcafEntidad === this.datos().caja)
      .map((caja) => ({ id: caja.idCcafEntidad, nombre: nombreCaja(caja) })),
  );
  readonly opcionesMutual = computed(() =>
    this.mutuales().map((mutual) => ({
      id: mutual.idOrganismoAdministradorLey16744,
      nombre: nombreMutual(mutual),
    })),
  );
  readonly errores = computed(() =>
    validarDatosEmpresa({ caja: this.caja(), idMutual: this.idMutual(), tasa: this.tasa() }),
  );
  readonly mes = computed(() => formatearPeriodo(this.periodo()));
  readonly nota = computed(() => {
    if (this.soloLectura() || this.confirmado()) return '';
    const origen = this.vienenDe();
    return origen
      ? `Confirme que estos datos siguen vigentes. Vienen de ${formatearPeriodo(origen).toLowerCase()}.`
      : 'Revise estos datos y confírmelos para calcular la nómina.';
  });
  readonly textoTasa = computed(() => {
    const adicional = leerTasa(this.tasa()) ?? 0;
    const basica = this.tasaBasica();
    return basica === null
      ? 'Está en la resolución de su mutual. Se suma a la tasa básica.'
      : `Está en la resolución de su mutual. Con la básica de ${tasa(basica)} suma ${tasa(basica + adicional)}.`;
  });

  guardar(): void {
    this.intentado.set(true);
    const tasaAdicional = leerTasa(this.tasa());
    if (this.guardando() || this.soloLectura() || tasaAdicional === null) return;
    if (Object.keys(this.errores()).length > 0) return;
    this.confirmar.emit({
      caja: this.caja(),
      idMutual: this.idMutual(),
      tasaAdicional,
      ausencias: this.ausencias(),
      gratificacion: this.gratificacion(),
    });
  }
}
