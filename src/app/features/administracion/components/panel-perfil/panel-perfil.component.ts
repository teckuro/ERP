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

import {
  ETIQUETAS_MODULO_PERMISO,
  moduloAdmiteEdicion,
  esModuloFijo,
  MODULOS_PERMISO,
  type ModuloPermiso,
} from '../../../../core/auth/erp-permisos-modulos.rules';
import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type {
  AccesoModulo,
  FormularioPerfil,
  PerfilVista,
} from '../../models/administracion-vista.model';
import type {
  GuardarPerfilAccesoInput,
  PerfilAcceso,
  RolBasePerfil,
} from '../../models/administracion.model';
import { AYUDA_NIVEL, TEXTOS_ACCESO } from '../../presenters/administracion-vista.presenter';
import { etiquetaRolBase } from '../../rules/administracion.rules';
import {
  accesosPerfil,
  datosDePerfil,
  esAccesoCompleto,
  formularioPerfil,
  NIVELES_ACCESO,
  validarPerfil,
  type ErroresPerfil,
} from '../../rules/perfil-acceso.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

const ACCESOS: readonly AccesoModulo[] = ['sin', 'ver', 'editar'];

/** Qué puede ver y editar quien tenga este perfil. */
@Component({
  selector: 'app-panel-perfil',
  imports: [IconoAccionComponent, FormsModule, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-administracion.css',
  ],
  templateUrl: './panel-perfil.component.html',
})
export class PanelPerfilComponent {
  /** `null`: se crea uno nuevo. */
  readonly perfil = input<PerfilVista | null>(null);
  /** Todos: para avisar nombres repetidos. */
  readonly perfiles = input<readonly PerfilAcceso[]>([]);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly guardar = output<GuardarPerfilAccesoInput>();
  readonly activar = output<boolean>();
  readonly cerrar = output<void>();

  readonly niveles = NIVELES_ACCESO.map((id) => ({ id, nombre: etiquetaRolBase(id) }));
  /** Administrador lo da el nivel de acceso y Empresas es solo del dueño: no se eligen aquí. */
  readonly pantallas = MODULOS_PERMISO.filter((modulo) => !esModuloFijo(modulo)).map((id) => ({
    id,
    nombre: ETIQUETAS_MODULO_PERMISO[id],
    accesos: ACCESOS.filter((acceso) => acceso !== 'editar' || moduloAdmiteEdicion(id)).map(
      (acceso) => ({ id: acceso, nombre: TEXTOS_ACCESO[acceso] }),
    ),
  }));

  private readonly inicial = computed(() => formularioPerfil(this.perfil()?.perfil ?? null));
  readonly formulario = linkedSignal(() => this.inicial());
  readonly conCambios = computed(
    () => JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly errores = signal<ErroresPerfil>({});
  readonly confirmando = signal(false);

  readonly accesoCompleto = computed(() => esAccesoCompleto(this.formulario()));
  readonly ayudaNivel = computed(() => AYUDA_NIVEL[this.formulario().rolBase]);
  readonly subtitulo = computed(() => {
    const perfil = this.perfil();
    if (!perfil) return 'Defina qué puede ver y editar';
    if (!perfil.perfil.activo) return 'Desactivado: no se puede asignar';
    if (perfil.usan === null) return '';
    return perfil.usan ? `Lo usan ${perfil.usanTexto}` : 'Nadie lo usa';
  });
  /** La base no deja desactivar uno en uso: el botón solo aparece cuando sirve. */
  readonly sePuedeDesactivar = computed(
    () => !!this.perfil()?.perfil.activo && this.perfil()?.usan === 0,
  );

  constructor() {
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(false);
    });
  }

  cambiar(cambio: Partial<FormularioPerfil>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    const pendientes = { ...this.errores() };
    for (const campo of Object.keys(cambio) as (keyof FormularioPerfil)[]) {
      if (campo !== 'rolBase') delete pendientes[campo];
    }
    this.errores.set(pendientes);
  }

  /** Cada nivel trae sus permisos habituales, que después se ajustan por pantalla. */
  elegirNivel(rolBase: RolBasePerfil): void {
    this.cambiar({ rolBase, accesos: accesosPerfil(rolBase) });
  }

  elegirAcceso(modulo: ModuloPermiso, acceso: AccesoModulo): void {
    this.cambiar({ accesos: { ...this.formulario().accesos, [modulo]: acceso } });
  }

  enviar(): void {
    if (this.guardando()) return;
    const id = this.perfil()?.id ?? null;
    const errores = validarPerfil(this.formulario(), this.perfiles(), id);
    this.errores.set(errores);
    if (!Object.keys(errores).length) this.guardar.emit(datosDePerfil(this.formulario(), id));
  }

  desactivar(): void {
    this.confirmando.set(false);
    this.activar.emit(false);
  }
}
