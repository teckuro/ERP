import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { CalendarInputComponent } from '../../../../shared/components/ui/forms/calendar-input/calendar-input.component';
import {
  SearchSelectComponent,
  type SearchSelectOption,
} from '../../../../shared/components/ui/forms/search-select.component';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import type {
  FeriadoEmpresa,
  PersonaVacaciones,
  RegistroVacaciones,
  SolicitudVacaciones,
} from '../../models/vacaciones.model';
import { diaDeRegreso, diasHabilesEntre, esFechaValida } from '../../rules/dias-vacaciones.rules';
import { revisarCierreColectivo } from '../../rules/revision-solicitud.rules';
import { redondearDias } from '../../rules/saldo-vacaciones.rules';
import {
  diasTexto,
  enDias,
  enPersonas,
  feriadosDePersona,
  notaFeriados,
  revisarPara,
  saldoDe,
} from '../../presenters/vacaciones-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export interface PedidoRevision {
  idsContrato: number[];
  desde: string;
  hasta: string;
}

export interface FalloRegistro {
  nombre: string;
  error: string;
}

interface Errores {
  persona?: string;
  desde?: string;
  hasta?: string;
  acuerdo?: string;
  general?: string;
}

/** Registrar vacaciones a una persona o a varias, con la revisión en vivo. */
@Component({
  selector: 'app-panel-registrar',
  imports: [
    IconoAccionComponent,
    CalendarInputComponent,
    FormsModule,
    PanelLateralComponent,
    SearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-vacaciones.css',
  ],
  templateUrl: './panel-registrar.component.html',
})
export class PanelRegistrarComponent {
  /** Vacío: se elige la persona. Más de uno: se registran y aprueban juntas. */
  readonly idsIniciales = input.required<readonly number[]>();
  readonly personas = input.required<readonly PersonaVacaciones[]>();
  readonly solicitudes = input<readonly SolicitudVacaciones[]>([]);
  readonly feriados = input<readonly FeriadoEmpresa[]>([]);
  readonly hoy = input.required<string>();
  /** Sin tope, el calendario solo ofrece hasta el año en curso. */
  protected readonly tope = computed(() => `${Number(this.hoy().slice(0, 4)) + 1}-12-31`);
  /** Contratos con otra ausencia en las fechas escritas, según el servidor. */
  readonly conAusencia = input<ReadonlySet<number>>(new Set());
  /** Ya quedaron guardados en un intento anterior. */
  readonly guardados = input<ReadonlySet<number>>(new Set());
  readonly fallos = input<readonly FalloRegistro[]>([]);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly revisar = output<PedidoRevision>();
  readonly registrar = output<RegistroVacaciones>();
  readonly cerrar = output<void>();

  private readonly idInicial = computed(() => {
    const ids = this.idsIniciales();
    return ids.length === 1 ? ids[0] : null;
  });
  readonly idElegido = linkedSignal<number | null>(() => this.idInicial());
  readonly desde = signal('');
  readonly hasta = signal('');
  readonly comentario = signal('');
  readonly cierre = signal(false);
  readonly acuerdo = signal(false);
  readonly errores = signal<Errores>({});
  readonly conCambios = computed(
    () =>
      this.idElegido() !== this.idInicial() ||
      !!this.desde() ||
      !!this.hasta() ||
      !!this.comentario().trim() ||
      this.cierre(),
  );

  readonly varias = computed(() => this.idsIniciales().length > 1);
  private readonly porId = computed(
    () => new Map(this.personas().map((persona) => [persona.idContrato, persona])),
  );
  private readonly elegidas = computed((): PersonaVacaciones[] => {
    const elegido = this.idElegido();
    const ids = this.varias()
      ? this.idsIniciales().filter((id) => !this.guardados().has(id))
      : elegido === null
        ? []
        : [elegido];
    return ids.flatMap((id) => this.porId().get(id) ?? []);
  });
  readonly persona = computed(() => (this.varias() ? null : (this.elegidas()[0] ?? null)));
  readonly fechasValidas = computed(
    () =>
      esFechaValida(this.desde()) && esFechaValida(this.hasta()) && this.hasta() >= this.desde(),
  );

  readonly titulo = computed(() =>
    this.varias()
      ? `Vacaciones para ${enPersonas(this.idsIniciales().length)}`
      : 'Registrar vacaciones',
  );
  readonly subtitulo = computed(() =>
    this.varias() ? 'Sirve para un cierre de la empresa' : 'La solicitud queda por responder',
  );
  readonly opciones = computed((): SearchSelectOption<number>[] =>
    this.personas().map((persona) => ({
      value: persona.idContrato,
      label: persona.nombre,
      description: persona.rut,
    })),
  );
  readonly notaPersona = computed(() => {
    const persona = this.persona();
    return persona
      ? `Hoy tiene ${diasTexto(saldoDe(persona, this.solicitudes(), this.hoy()).saldo)} días hábiles de saldo.`
      : '';
  });

  private readonly revisiones = computed(() => {
    if (!this.fechasValidas()) return [];
    const contexto = {
      personas: this.personas(),
      solicitudes: this.solicitudes(),
      feriados: this.feriados(),
    };
    const pedido = { desde: this.desde(), hasta: this.hasta(), conAusencia: this.conAusencia() };
    return this.elegidas().map((persona) => ({
      persona,
      revision: revisarPara(persona, pedido, contexto),
    }));
  });
  readonly una = computed(() => (this.varias() ? null : (this.revisiones()[0]?.revision ?? null)));
  readonly fuera = computed(() =>
    this.varias() ? this.revisiones().filter((r) => r.revision.bloqueos.length > 0) : [],
  );
  private readonly bien = computed(() =>
    this.revisiones().filter((r) => r.revision.bloqueos.length === 0),
  );
  readonly anticipos = computed(() =>
    this.bien()
      .map(({ persona, revision }) => ({
        id: persona.idContrato,
        nombre: persona.nombre,
        dias: redondearDias(revision.anticipo),
      }))
      .filter((a) => a.dias > 0)
      .map((a) => ({ ...a, texto: enDias(a.dias) })),
  );
  readonly bloqueosCierre = computed(() => {
    if (!this.varias() || !this.cierre() || !this.fechasValidas()) return [];
    return [
      ...new Set(
        this.elegidas().flatMap(
          (persona) =>
            revisarCierreColectivo(
              this.desde(),
              this.hasta(),
              feriadosDePersona(this.feriados(), persona),
            ).bloqueos,
        ),
      ),
    ];
  });

  readonly resumen = computed(() => {
    if (!this.fechasValidas()) return null;
    const persona = this.persona();
    const propios = persona
      ? feriadosDePersona(this.feriados(), persona)
      : this.feriados()
          .filter((f) => f.idSucursal === null)
          .map((f) => f.fecha);
    const saldo = this.una()?.saldoDespues;
    return {
      dias: diasHabilesEntre(this.desde(), this.hasta(), propios),
      nota: notaFeriados(this.desde(), this.hasta(), persona, this.feriados()),
      regreso: formatearFecha(diaDeRegreso(this.hasta(), propios)),
      saldo: saldo === null || saldo === undefined ? null : diasTexto(saldo),
      notaSaldo: `Con los días que habrá ganado al ${formatearFecha(this.desde())}`,
    };
  });
  /** Art. 76: en el cierre de la empresa los días se anticipan sin acuerdo escrito. */
  readonly esCierre = computed(() => this.varias() && this.cierre());
  readonly anticipadosCierre = computed(() =>
    this.anticipos()
      .map((a) => `${a.nombre} (${a.texto})`)
      .join(', '),
  );
  readonly textoBoton = computed(() => {
    if (!this.varias()) return 'Registrar solicitud';
    return `Registrar y aprobar ${this.fechasValidas() ? this.bien().length : ''}`.trim();
  });
  readonly enPersonas = enPersonas;

  private readonly clave = computed(() =>
    this.fechasValidas() && this.elegidas().length
      ? `${this.elegidas()
          .map((p) => p.idContrato)
          .join(',')}|${this.desde()}|${this.hasta()}`
      : '',
  );

  constructor() {
    effect(() => {
      if (!this.clave()) return;
      untracked(() =>
        this.revisar.emit({
          idsContrato: this.elegidas().map((p) => p.idContrato),
          desde: this.desde(),
          hasta: this.hasta(),
        }),
      );
    });
  }

  elegir(id: number | null): void {
    this.idElegido.set(id);
    this.acuerdo.set(false);
    this.limpiarErrores();
  }

  cambiarFecha(campo: 'desde' | 'hasta', valor: string | null): void {
    this[campo].set(valor ?? '');
    this.acuerdo.set(false);
    this.limpiarErrores();
  }

  marcarAcuerdo(marcado: boolean): void {
    this.acuerdo.set(marcado);
    this.limpiarErrores();
  }

  enviar(): void {
    if (this.guardando()) return;
    const errores: Errores = {};
    if (!this.varias() && !this.persona()) errores.persona = 'Elija a la persona.';
    if (!this.desde()) errores.desde = 'Indique la fecha.';
    if (!this.hasta() || this.hasta() < this.desde()) {
      errores.hasta = 'Debe ser igual o posterior al inicio.';
    }
    this.errores.set(errores);
    if (Object.keys(errores).length || !this.fechasValidas()) return;
    if (this.una()?.bloqueos.length || this.bloqueosCierre().length) return;
    const bien = this.bien();
    if (!bien.length) {
      this.errores.set({ general: 'Nadie puede tomar esos días.' });
      return;
    }
    const anticipos = this.anticipos();
    const conAcuerdo = anticipos.length > 0 && !this.esCierre();
    if (conAcuerdo && !this.acuerdo()) {
      this.errores.set({ acuerdo: 'Confirme que hay acuerdo por escrito.' });
      return;
    }
    this.registrar.emit({
      idsContrato: bien.map((r) => r.persona.idContrato),
      desde: this.desde(),
      hasta: this.hasta(),
      comentario: this.comentario().trim(),
      aprobar: this.varias(),
      cierreColectivo: this.esCierre(),
      anticipos: Object.fromEntries(anticipos.map((a) => [a.id, a.dias])),
      acuerdoAnticipo: conAcuerdo,
    });
  }

  private limpiarErrores(): void {
    this.errores.set({});
  }
}
