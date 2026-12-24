import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Check, LucideAngularModule } from 'lucide-angular';

import {
  etiquetaPeriodoDesdeYm,
  mesCortoDesdeYm,
  primerDiaSqlDesdeYm,
  ultimoDiaSqlDesdeYm,
} from '../../../../../core/services/periodo-activo.service';
import { MessageBoxComponent } from '../../../../../shared/components/ui/feedback/message-box/message-box.component';
import { normalizarTexto } from '../../../../../shared/dominio/busqueda';
import { PanelLateralComponent } from '../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../../shared/components/ui/forms/search-select.component';
import { formatearFecha } from '../../../../../shared/dominio/fecha';
import { formatearClp } from '../../../../../shared/dominio/moneda';
import {
  TIPOS_VALOR_HD,
  type ConceptoListado,
  type ContratoResumenPersona,
  type HaberDescuentoTipoValor,
} from '../../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import {
  MOTIVOS_AUSENCIA_OPCIONES,
  MOTIVOS_AUSENCIA_REGISTRO,
  requiereFolioLicencia,
} from '../../models/motivo-ausencia.model';
import type {
  CampoFormularioMovimiento,
  ErroresFormularioMovimiento,
  FormularioMovimiento,
  MovimientoVista,
  PersonaMovimientos,
  TipoMovimientoVista,
} from '../../models/movimiento-vista.model';
import { cantidadEnTexto } from '../../presenters/movimientos-vista.presenter';
import {
  cambiarTipoFormulario,
  conceptoDescuenta,
  cuotasDesdeFechas,
  formularioDesdeMovimiento,
  formularioInicial,
  hastaDesdeCuotas,
  ORDEN_CAMPOS,
  validarFormularioMovimiento,
} from '../../rules/movimiento-registro.rules';
import type { FalloRegistro } from '../../services/registro-movimientos.service';
import { calcularDiasInclusiveSql } from '../../utils/novedades-ausencia-rango.util';

const MAXIMO_SUGERENCIAS = 5;

interface FilaPersona extends PersonaMovimientos {
  elegida: boolean;
  fallo: string;
}

/** Un solo formulario para lo del mes, lo que se repite y las ausencias, para una o más personas. */
@Component({
  selector: 'app-panel-registro-movimiento',
  imports: [
    CalendarInputComponent,
    FormsModule,
    LucideAngularModule,
    MessageBoxComponent,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../../empleados/components/form-empleado-shared.css',
    '../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-registro-movimiento.component.css',
  ],
  templateUrl: './panel-registro-movimiento.component.html',
})
export class PanelRegistroMovimientoComponent implements OnInit {
  readonly periodo = input.required<string>();
  readonly personas = input.required<readonly PersonaMovimientos[]>();
  readonly conceptos = input.required<readonly ConceptoListado[]>();
  readonly tipoInicial = input<TipoMovimientoVista>('mes');
  readonly personasIniciales = input<readonly number[]>([]);
  /** Con un movimiento se edita; sin él se registra uno nuevo. */
  readonly movimiento = input<MovimientoVista | null>(null);
  readonly contratos = input<readonly ContratoResumenPersona[]>([]);
  readonly conVolver = input(false);
  readonly guardando = input(false);
  readonly mensajeError = input('');
  /** Personas a las que no se les pudo guardar en el último intento. */
  readonly fallos = input<readonly FalloRegistro[]>([]);
  readonly guardar = output<FormularioMovimiento>();
  readonly cerrar = output<void>();
  readonly volver = output<void>();
  /** Cambió a quién se le registra: el contenedor trae sus contratos si es una sola persona. */
  readonly personasElegidas = output<readonly number[]>();

  private readonly elemento: ElementRef<HTMLElement> = inject(ElementRef);

  readonly visto = Check;
  readonly tiposValor = TIPOS_VALOR_HD;
  readonly tipos: readonly { id: TipoMovimientoVista; etiqueta: string }[] = [
    { id: 'mes', etiqueta: 'Del mes' },
    { id: 'repite', etiqueta: 'Se repite' },
    { id: 'ausencia', etiqueta: 'Ausencia' },
  ];

  readonly formulario = signal<FormularioMovimiento>(formularioInicial('mes', ''));
  /** El monto se escribe como texto: admite «84.500» y «1,5». */
  readonly montoTexto = signal('');
  readonly cantidadTexto = signal('');
  readonly busqueda = signal('');
  readonly intento = signal(false);
  readonly confirmarSalida = signal<'cerrar' | 'volver' | null>(null);
  private readonly inicial = signal('');

  readonly editando = computed(() => this.movimiento() !== null);
  readonly titulo = computed(() =>
    this.editando() ? 'Editar movimiento' : 'Registrar movimiento',
  );
  readonly subtitulo = computed(
    () => this.movimiento()?.persona ?? etiquetaPeriodoDesdeYm(this.periodo()),
  );
  readonly minimo = computed(() => primerDiaSqlDesdeYm(this.periodo()));
  readonly maximo = computed(() => ultimoDiaSqlDesdeYm(this.periodo()));

  readonly errores = computed((): ErroresFormularioMovimiento =>
    this.intento() ? validarFormularioMovimiento(this.formulario(), this.periodo()) : {},
  );
  /** Con algún dato de «Más datos» o un error ahí, se muestra abierto. */
  readonly masDatosAbierto = signal(false);

  readonly concepto = computed(
    () => this.conceptos().find((c) => c.idConcepto === this.formulario().idConcepto) ?? null,
  );
  readonly opcionesConcepto = computed((): SearchSelectOption<number>[] => {
    const opciones = this.conceptos().map((concepto) => ({
      value: concepto.idConcepto,
      label: concepto.nombre,
      description: conceptoDescuenta(concepto) ? 'Descuenta' : 'Suma',
    }));
    // Un concepto que ya no se ofrece no debe verse vacío al editar.
    const movimiento = this.movimiento();
    const idActual = movimiento?.novedad?.idConcepto ?? movimiento?.asignacion?.idConcepto;
    if (movimiento && idActual && !opciones.some((opcion) => opcion.value === idActual)) {
      opciones.unshift({ value: idActual, label: movimiento.nombre, description: 'Ya no vigente' });
    }
    return opciones;
  });
  readonly motivos = computed(() => {
    const actual = this.movimiento()?.novedad?.codigoMotivoAusencia;
    return requiereFolioLicencia(actual) ? MOTIVOS_AUSENCIA_OPCIONES : MOTIVOS_AUSENCIA_REGISTRO;
  });
  readonly esLicencia = computed(() => requiereFolioLicencia(this.formulario().motivo));

  readonly filasPersonas = computed((): FilaPersona[] => {
    const elegidas = new Set(this.formulario().personas);
    const fallos = new Map(this.fallos().map((fallo) => [fallo.idPersona, fallo.motivo]));
    const texto = normalizarTexto(this.busqueda());
    const sugeridas = !texto
      ? []
      : this.personas()
          .filter((persona) => !elegidas.has(persona.idPersona) && coincide(persona, texto))
          .slice(0, MAXIMO_SUGERENCIAS);
    return [
      ...this.personas().filter((persona) => elegidas.has(persona.idPersona)),
      ...sugeridas,
    ].map((persona) => ({
      ...persona,
      elegida: elegidas.has(persona.idPersona),
      fallo: fallos.get(persona.idPersona) ?? '',
    }));
  });
  /** Al buscar un departamento se ofrece agregar a todas sus personas de una vez. */
  readonly departamentoCompleto = computed(() => {
    const texto = normalizarTexto(this.busqueda());
    if (texto.length < 3) return null;
    const nombre = this.personas().find((persona) =>
      normalizarTexto(persona.departamento).startsWith(texto),
    )?.departamento;
    if (!nombre) return null;
    const elegidas = new Set(this.formulario().personas);
    const faltan = this.personas().filter(
      (persona) => persona.departamento === nombre && !elegidas.has(persona.idPersona),
    );
    return faltan.length > 1 ? { nombre, ids: faltan.map((persona) => persona.idPersona) } : null;
  });
  readonly sinResultados = computed(
    () => !!normalizarTexto(this.busqueda()) && this.filasPersonas().every((fila) => fila.elegida),
  );

  readonly notaMonto = computed(() => {
    const { monto, tipo, tipoValor, personas } = this.formulario();
    if (!monto || monto <= 0 || !this.concepto()) return '';
    const verbo = conceptoDescuenta(this.concepto()) ? 'Descuenta' : 'Suma';
    if (tipo === 'repite' && tipoValor !== 'FIJO') {
      return `${verbo} según el valor de cada mes.`;
    }
    const cuantas = Math.max(personas.length, 1);
    return `${verbo} ${formatearClp(monto * cuantas)}${cuantas > 1 ? ' en total' : ''}`;
  });
  readonly etiquetaMonto = computed(() => {
    const { tipo, tipoValor } = this.formulario();
    if (tipo !== 'repite' || tipoValor === 'FIJO') {
      return this.editando() ? 'Monto' : 'Monto por persona';
    }
    return tipoValor === 'PORCENTAJE' ? 'Porcentaje' : `Cantidad en ${tipoValor}`;
  });
  readonly notaCuotas = computed(() => {
    const { cuotas, hasta } = this.formulario();
    return cuotas && hasta ? `Termina el ${formatearFecha(hasta)}.` : 'Vacío: sin término.';
  });
  readonly notaDias = computed(() => {
    const { desde, hasta } = this.formulario();
    const dias = calcularDiasInclusiveSql(desde, hasta);
    return dias ? cantidadEnTexto(dias, 'dias') : '';
  });
  readonly notaMotivo = computed(() => {
    switch (this.formulario().motivo) {
      case 'AUSENCIA_INJUSTIFICADA':
      case 'PERMISO_SIN_GOCE':
        return 'Se descuentan los días del sueldo.';
      case 'PERMISO_LEGAL':
        return 'No cambia el sueldo.';
      default:
        return this.esLicencia()
          ? ''
          : 'Las licencias se registran en Licencias médicas y llegan aquí solas.';
    }
  });
  readonly etiquetaGuardar = computed(() => {
    if (this.guardando()) return 'Guardando…';
    if (this.editando()) return 'Guardar cambios';
    const cuantas = this.formulario().personas.length;
    return cuantas > 1 ? `Registrar para ${cuantas} personas` : 'Registrar';
  });
  readonly mesEnTexto = computed(() => mesCortoDesdeYm(this.periodo()).toLowerCase());

  ngOnInit(): void {
    const movimiento = this.movimiento();
    const formulario = movimiento
      ? formularioDesdeMovimiento(movimiento, this.periodo())
      : formularioInicial(this.tipoInicial(), this.periodo(), this.personasIniciales());
    this.formulario.set(formulario);
    this.montoTexto.set(numeroEditable(formulario.monto));
    this.cantidadTexto.set(numeroEditable(formulario.cantidad));
    this.masDatosAbierto.set(
      !!(formulario.cantidad || formulario.referencia || formulario.observacion),
    );
    this.inicial.set(this.huella());
    if (formulario.personas.length > 0) this.personasElegidas.emit(formulario.personas);
  }

  cambiar(cambios: Partial<FormularioMovimiento>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambios }));
  }

  cambiarTipo(tipo: TipoMovimientoVista): void {
    this.formulario.update((actual) => cambiarTipoFormulario(actual, tipo, this.periodo()));
    this.montoTexto.set(numeroEditable(this.formulario().monto));
    this.cantidadTexto.set('');
    this.intento.set(false);
  }

  cambiarMonto(texto: string): void {
    this.montoTexto.set(texto);
    this.cambiar({ monto: leerNumero(texto) });
  }

  cambiarCantidad(texto: string): void {
    this.cantidadTexto.set(texto);
    this.cambiar({ cantidad: leerNumero(texto) });
  }

  cambiarUnidadValor(tipoValor: HaberDescuentoTipoValor): void {
    this.cambiar({ tipoValor, monto: null });
    this.montoTexto.set('');
  }

  cambiarCuotas(texto: string): void {
    const cuotas = texto.trim() ? Number(texto) : null;
    this.cambiar({ cuotas, hasta: hastaDesdeCuotas(this.formulario().desde, cuotas) });
  }

  cambiarDesde(desde: string): void {
    const { tipo, cuotas, hasta } = this.formulario();
    this.cambiar({
      desde,
      ...(tipo === 'repite' && cuotas ? { hasta: hastaDesdeCuotas(desde, cuotas) } : {}),
      // En una ausencia de un día basta con indicar la fecha una vez.
      ...(tipo === 'ausencia' && !hasta ? { hasta: desde } : {}),
    });
  }

  cambiarHasta(hasta: string): void {
    const { tipo, desde } = this.formulario();
    this.cambiar({
      hasta,
      ...(tipo === 'repite' ? { cuotas: cuotasDesdeFechas(desde, hasta) } : {}),
    });
  }

  alternarPersona(idPersona: number): void {
    const { personas } = this.formulario();
    this.elegirPersonas(
      personas.includes(idPersona)
        ? personas.filter((id) => id !== idPersona)
        : [...personas, idPersona],
    );
    // Si quedan más personas con ese texto, se sigue eligiendo sin volver a escribirlo.
    if (this.filasPersonas().every((persona) => persona.elegida)) this.busqueda.set('');
  }

  agregarPersonas(ids: readonly number[]): void {
    this.elegirPersonas([...new Set([...this.formulario().personas, ...ids])]);
    this.busqueda.set('');
  }

  private elegirPersonas(personas: number[]): void {
    this.cambiar({ personas, idContrato: null });
    this.personasElegidas.emit(personas);
  }

  enviar(): void {
    if (this.guardando()) return;
    this.intento.set(true);
    const errores = this.errores();
    const primero = ORDEN_CAMPOS.find((campo) => errores[campo]);
    if (!primero) {
      this.guardar.emit(this.formulario());
      return;
    }
    if (errores.cantidad || errores.hasta) this.masDatosAbierto.set(true);
    setTimeout(() => this.enfocar(primero));
  }

  /** Al cerrar con datos escritos se pregunta antes de perderlos. */
  salir(como: 'cerrar' | 'volver'): void {
    if (this.guardando()) return;
    if (this.huella() !== this.inicial()) {
      this.confirmarSalida.set(como);
      return;
    }
    this.emitirSalida(como);
  }

  descartar(): void {
    const como = this.confirmarSalida();
    this.confirmarSalida.set(null);
    if (como) this.emitirSalida(como);
  }

  private emitirSalida(como: 'cerrar' | 'volver'): void {
    if (como === 'cerrar') this.cerrar.emit();
    else this.volver.emit();
  }

  private huella(): string {
    return JSON.stringify([this.formulario(), this.montoTexto(), this.cantidadTexto()]);
  }

  private enfocar(campo: CampoFormularioMovimiento): void {
    this.elemento.nativeElement
      .querySelector<HTMLElement>(`[data-campo="${campo}"] :is(input, select, button)`)
      ?.focus();
  }
}

function coincide(persona: PersonaMovimientos, texto: string): boolean {
  const rut = persona.rut.replace(/[^0-9kK]/g, '').toLowerCase();
  const soloRut = texto.replace(/[.\-\s]/g, '');
  return (
    normalizarTexto(`${persona.nombre} ${persona.departamento}`).includes(texto) ||
    (/^\d[\dk]*$/.test(soloRut) && rut.includes(soloRut))
  );
}

/** «84.500» son miles y «1,5» decimales, como se escribe en Chile. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, '');
  if (!limpio) return null;
  const sinMiles = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio) ? limpio.replace(/\./g, '') : limpio;
  const valor = Number(sinMiles.replace(',', '.'));
  return Number.isFinite(valor) ? valor : null;
}

function numeroEditable(valor: number | null): string {
  return valor == null ? '' : String(valor).replace('.', ',');
}
