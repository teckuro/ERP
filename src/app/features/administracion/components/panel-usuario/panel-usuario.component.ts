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

import { MessageBoxComponent } from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { UsuarioVista } from '../../models/administracion-vista.model';
import type {
  CrearUsuarioInput,
  EditarUsuarioInput,
  PerfilAcceso,
} from '../../models/administracion.model';
import { AYUDA_NIVEL } from '../../presenters/administracion-vista.presenter';
import {
  buscarPerfil,
  cambiosUsuario,
  generarPasswordTemporal,
  validarEmailUsuario,
  validarNombreUsuario,
  validarPasswordTemporal,
} from '../../rules/administracion.rules';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

type Campo = 'nombre' | 'email' | 'idPerfil' | 'password';
type Formulario = {
  nombre: string;
  email: string;
  idPerfil: number | null;
  password: string;
};

/** Crear un usuario, corregir sus datos o quitarle el acceso. */
@Component({
  selector: 'app-panel-usuario',
  imports: [IconoAccionComponent, FormsModule, MessageBoxComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: [
    '../../../empleados/components/form-empleado-shared.css',
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    '../panel-administracion.css',
  ],
  templateUrl: './panel-usuario.component.html',
})
export class PanelUsuarioComponent {
  /** `null`: se crea uno nuevo. */
  readonly usuario = input<UsuarioVista | null>(null);
  /** El que se acaba de crear: única vez que se muestra su contraseña temporal. */
  readonly creado = input<CrearUsuarioInput | null>(null);
  /** Todos: para avisar correos repetidos. */
  readonly usuarios = input<readonly UsuarioVista[]>([]);
  readonly perfiles = input<readonly PerfilAcceso[]>([]);
  readonly guardando = input(false);
  readonly mensajeError = input('');

  readonly crear = output<CrearUsuarioInput>();
  readonly guardar = output<EditarUsuarioInput>();
  readonly enviarEnlace = output<void>();
  readonly cambiarAcceso = output<boolean>();
  readonly cerrar = output<void>();

  private readonly inicial = computed((): Formulario => {
    const usuario = this.usuario()?.usuario;
    return {
      nombre: usuario?.nombre ?? '',
      email: usuario?.email ?? '',
      idPerfil: usuario?.idPerfil ?? null,
      password: usuario ? '' : generarPasswordTemporal(),
    };
  });
  readonly formulario = linkedSignal(() => this.inicial());
  /** Ya creado, lo escrito quedó guardado. */
  readonly conCambios = computed(
    () => !this.creado() && JSON.stringify(this.formulario()) !== JSON.stringify(this.inicial()),
  );
  readonly errores = signal<Partial<Record<Campo, string>>>({});
  readonly confirmando = signal(false);
  readonly copia = signal('Copiar');

  readonly titulo = computed(() => {
    if (this.creado()) return 'Usuario creado';
    return this.usuario()?.nombre ?? 'Nuevo usuario';
  });
  readonly subtitulo = computed(() => {
    const creado = this.creado();
    if (creado) return creado.nombre;
    const usuario = this.usuario();
    if (!usuario) return 'Entrará con una contraseña temporal';
    if (usuario.estado === 'sinAcceso') return 'Sin acceso';
    return usuario.ultimoIngreso
      ? `Último ingreso: ${usuario.ultimoIngresoTexto.toLowerCase()}`
      : 'Aún no ha entrado';
  });
  /** Los que se pueden asignar, más el que ya tiene aunque esté desactivado. */
  readonly opcionesPerfil = computed(() =>
    this.perfiles().filter(
      ({ activo, idPerfil }) => activo || idPerfil === this.usuario()?.usuario.idPerfil,
    ),
  );
  readonly notaPerfil = computed(() => {
    if (this.usuario()?.propio) {
      return 'Es su propio usuario: otro administrador debe cambiar su perfil o quitarle el acceso.';
    }
    const perfil = buscarPerfil(this.perfiles(), this.formulario().idPerfil);
    return perfil ? perfil.descripcion || AYUDA_NIVEL[perfil.rolBase] : '';
  });

  constructor() {
    // Si falla, el mensaje queda en el panel: la ventana no debe taparlo.
    effect(() => {
      if (this.mensajeError()) this.confirmando.set(false);
    });
  }

  cambiar(cambio: Partial<Formulario>): void {
    this.formulario.update((actual) => ({ ...actual, ...cambio }));
    const pendientes = { ...this.errores() };
    for (const campo of Object.keys(cambio) as Campo[]) delete pendientes[campo];
    this.errores.set(pendientes);
  }

  generarOtra(): void {
    this.cambiar({ password: generarPasswordTemporal() });
  }

  enviar(): void {
    if (this.guardando()) return;
    const usuario = this.usuario()?.usuario;
    if (!usuario) {
      this.enviarNuevo();
      return;
    }
    const cambios = cambiosUsuario(usuario, this.formulario());
    // Solo se exige un nombre válido si se cambia: hay cuentas antiguas sin nombre.
    const nombre = cambios?.nombre === undefined ? null : validarNombreUsuario(cambios.nombre);
    if (nombre?.mensaje) this.errores.set({ nombre: nombre.mensaje });
    else if (cambios) this.guardar.emit(cambios);
    else this.cerrar.emit();
  }

  private enviarNuevo(): void {
    const { password, idPerfil, ...datos } = this.formulario();
    const nombre = datos.nombre.trim();
    const email = datos.email.trim().toLowerCase();
    const repetido = this.usuarios().some(({ correo }) => correo.toLowerCase() === email);
    const errores: Partial<Record<Campo, string | null>> = {
      nombre: validarNombreUsuario(nombre).mensaje,
      email:
        validarEmailUsuario(email).mensaje ??
        (repetido ? 'Ya hay un usuario con ese correo.' : null),
      idPerfil: idPerfil === null ? 'Elija el perfil.' : null,
      password: validarPasswordTemporal(password).mensaje,
    };
    const conError = Object.entries(errores).filter(([, mensaje]) => mensaje);
    this.errores.set(Object.fromEntries(conError));
    if (!conError.length && idPerfil !== null) {
      this.crear.emit({ nombre, email, password, idPerfil });
    }
  }

  async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.creado()?.password ?? '');
      this.copia.set('Copiada');
    } catch {
      this.copia.set('No se pudo copiar');
    }
  }

  quitarAcceso(): void {
    this.confirmando.set(false);
    this.cambiarAcceso.emit(false);
  }
}
