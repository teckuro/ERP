import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
  type OnInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import { sumarDias } from '../../../../shared/dominio/feriados';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  CatalogosCuenta,
  CuentaEmpresa,
  CuentaNueva,
  PagoPendiente,
  PedidoArchivo,
} from '../../models/pago.model';
import {
  DIAS_MAXIMOS_PAGO,
  glosaSugerida,
  LARGO_GLOSA,
  numeroCuentaValido,
  plural,
  porBanco,
  totalDe,
  validarArchivo,
  type ErroresArchivo,
} from '../../presenters/pagos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

interface ErroresCuenta {
  banco?: string;
  tipo?: string;
  numero?: string;
}

/** Crear el archivo del banco; si la empresa no tiene cuenta, se agrega aquí mismo. */
@Component({
  selector: 'app-panel-crear-archivo',
  imports: [IconoAccionComponent, CalendarInputComponent, FormsModule, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-pagos.css',
  ],
  templateUrl: './panel-crear.component.html',
})
export class PanelCrearArchivoComponent implements OnInit {
  readonly pagos = input.required<readonly PagoPendiente[]>();
  /** Cuántos de los elegidos no se pueden enviar. */
  readonly fuera = input(0);
  readonly cuentas = input.required<readonly CuentaEmpresa[]>();
  readonly catalogos = input<CatalogosCuenta | null>(null);
  readonly hoy = input.required<string>();
  /** Cuenta recién agregada, para dejarla elegida. */
  readonly cuentaNueva = input<number | null>(null);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly crear = output<PedidoArchivo>();
  readonly agregarCuenta = output<CuentaNueva>();
  readonly pedirCatalogos = output<void>();
  readonly cerrar = output<void>();

  private readonly cuentaSugerida = computed(
    () => this.cuentaNueva() ?? this.cuentas()[0]?.id ?? null,
  );
  readonly idCuenta = linkedSignal<number | null>(() => this.cuentaSugerida());
  readonly agregando = linkedSignal(() => {
    this.cuentaNueva();
    return this.cuentas().length === 0;
  });
  readonly fecha = signal('');
  readonly glosa = signal('');
  readonly errores = signal<ErroresArchivo>({});
  readonly banco = signal<number | null>(null);
  readonly tipo = signal<number | null>(null);
  readonly numero = signal('');
  readonly erroresCuenta = signal<ErroresCuenta>({});
  readonly conCambios = computed(
    () =>
      this.idCuenta() !== this.cuentaSugerida() ||
      this.fecha() !== this.hoy() ||
      this.glosa() !== glosaSugerida(this.pagos()) ||
      (this.agregando() &&
        (this.banco() !== null || this.tipo() !== null || !!this.numero().trim())),
  );

  readonly largoGlosa = LARGO_GLOSA;
  readonly clp = formatearClp;
  readonly total = computed(() => totalDe(this.pagos()));
  readonly bancos = computed(() => porBanco(this.pagos()));
  readonly maximo = computed(() => sumarDias(this.hoy(), DIAS_MAXIMOS_PAGO));
  readonly subtitulo = computed(() => {
    const personas = new Set(this.pagos().map((p) => p.idPersona)).size;
    return `${plural(personas, 'persona', 'personas')}, ${formatearClp(this.total())}`;
  });
  readonly textoFuera = computed(() =>
    plural(this.fuera(), 'pago queda fuera', 'pagos quedan fuera'),
  );
  readonly textoCantidad = (n: number) => plural(n, 'transferencia', 'transferencias');

  ngOnInit(): void {
    this.fecha.set(this.hoy());
    this.glosa.set(glosaSugerida(this.pagos()));
    if (this.cuentas().length === 0) this.pedirCatalogos.emit();
  }

  abrirCuenta(): void {
    this.agregando.set(true);
    this.pedirCatalogos.emit();
  }

  enviar(): void {
    if (this.guardando()) return;
    if (this.agregando()) return this.guardarCuenta();
    const datos = { idCuenta: this.idCuenta(), fecha: this.fecha(), glosa: this.glosa() };
    const errores = validarArchivo(datos, this.hoy());
    this.errores.set(errores);
    if (Object.keys(errores).length || !this.pagos().length) return;
    this.crear.emit({
      idCuenta: datos.idCuenta!,
      fecha: datos.fecha,
      glosa: datos.glosa.trim(),
      origenes: this.pagos().map((p) => ({ origen: p.origen, id: p.idOrigen })),
      total: this.total(),
    });
  }

  private guardarCuenta(): void {
    const errores: ErroresCuenta = {};
    const [idBanco, idTipo, numero] = [this.banco(), this.tipo(), this.numero().trim()];
    if (idBanco === null) errores.banco = 'Elija el banco.';
    if (idTipo === null) errores.tipo = 'Elija el tipo.';
    if (!numeroCuentaValido(numero)) errores.numero = 'Solo números y guion, hasta 30.';
    this.erroresCuenta.set(errores);
    if (Object.keys(errores).length) return;
    this.agregarCuenta.emit({ idBanco: idBanco!, idTipo: idTipo!, numero });
  }
}
