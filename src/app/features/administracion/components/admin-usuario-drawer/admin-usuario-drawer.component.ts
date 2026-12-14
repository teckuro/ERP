import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import {
  MessageBoxComponent,
  type MessageBoxAction,
} from '../../../../shared/components/ui/feedback/message-box/message-box.component';
import type { EditarUsuarioInput, PerfilAcceso, UsuarioErp } from '../../models/administracion.model';
import {
  buscarPerfil,
  cambiosUsuario,
  etiquetaEstadoUsuario,
  etiquetaRolBase,
  generarPasswordTemporal,
  nombrePerfil,
  resumenAccesoUsuario,
  tiempoRelativo,
  validarFormularioCrearUsuario,
  validarNombreUsuario,
} from '../../rules/administracion.rules';

export type AdminUsuarioDrawerModo = 'crear' | 'editar';

@Component({
  selector: 'app-admin-usuario-drawer',
  standalone: true,
  imports: [CommonModule, FormsModule, MessageBoxComponent],
  templateUrl: './admin-usuario-drawer.component.html',
  styleUrl: './admin-usuario-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AdminUsuarioDrawerComponent {
  // Entradas como señales: los `computed` de abajo dependen de ellas. Con @Input() el botón
  // «Crear usuario» seguía activo mientras se guardaba.
  readonly modo = input.required<AdminUsuarioDrawerModo>();
  readonly usuario = input<UsuarioErp | null>(null);
  readonly perfiles = input<readonly PerfilAcceso[]>([]);
  readonly guardando = input(false);
  /** Bloquea cerrar el drawer mientras hay un MessageBox de error encima. */
  readonly bloquearCierre = input(false);

  readonly cerrar = output<void>();
  readonly crear = output<{
    email: string;
    nombre: string;
    password: string;
    idPerfil: number;
  }>();
  readonly guardarCambios = output<EditarUsuarioInput>();
  readonly enviarRecuperacion = output<void>();
  readonly desactivar = output<void>();
  readonly reactivar = output<void>();

  readonly email = signal('');
  readonly nombre = signal('');
  readonly password = signal('');
  readonly idPerfil = signal<number | null>(null);
  readonly formTocado = signal(false);

  readonly perfilesActivos = computed(() => this.perfiles().filter((p) => p.activo));

  readonly perfilSeleccionado = computed(() => buscarPerfil(this.perfiles(), this.idPerfil()));

  readonly perfilActual = computed(() => {
    const u = this.usuario();
    return this.modo() === 'editar' && u ? buscarPerfil(this.perfiles(), u.idPerfil) : null;
  });

  /** Cambios pendientes de la ficha; null si no hay nada que guardar. */
  readonly cambios = computed(() => {
    const u = this.usuario();
    if (this.modo() !== 'editar' || !u) return null;
    return cambiosUsuario(u, { nombre: this.nombre(), idPerfil: this.idPerfil() });
  });

  readonly perfilCambiara = computed(() => this.cambios()?.idPerfil !== undefined);

  /** Solo se exige un nombre válido si se está cambiando: hay cuentas antiguas sin nombre. */
  readonly errorNombreEdicion = computed(() => {
    const nombre = this.cambios()?.nombre;
    return nombre === undefined ? null : validarNombreUsuario(nombre).mensaje;
  });

  readonly validacionCrear = computed(() =>
    validarFormularioCrearUsuario({
      email: this.email(),
      nombre: this.nombre(),
      password: this.password(),
      idPerfil: this.idPerfil(),
      perfilesActivos: this.perfilesActivos().length,
    }),
  );

  readonly puedeCrear = computed(() => this.validacionCrear().valido);

  readonly tituloModal = computed(() => {
    const u = this.usuario();
    if (this.modo() === 'editar' && u) return u.nombre?.trim() || u.email || 'Usuario';
    return 'Crear usuario';
  });

  readonly subtituloModal = computed(() => {
    if (this.modo() === 'crear') {
      return 'Complete los datos de acceso. Entregue la contraseña temporal por un canal seguro.';
    }
    return this.usuario()?.email ?? 'Revise el acceso y el perfil asignado.';
  });

  readonly accionesModal = computed<MessageBoxAction[]>(() => {
    if (this.modo() === 'crear') {
      return [
        { label: 'Cancelar', role: 'ghost', value: 'cancelar' },
        {
          label: this.guardando() ? 'Creando…' : 'Crear usuario',
          role: 'primary',
          value: 'crear',
          disabled: this.guardando() || !this.puedeCrear(),
        },
      ];
    }

    const u = this.usuario();
    const izquierda: MessageBoxAction[] = u?.desactivado
      ? [{ label: 'Reactivar acceso', role: 'ghost', value: 'reactivar', align: 'left', disabled: this.guardando() }]
      : [
          {
            label: 'Desactivar acceso',
            role: 'danger',
            value: 'desactivar',
            align: 'left',
            disabled: this.guardando(),
          },
        ];

    return [
      ...izquierda,
      { label: 'Cancelar', role: 'ghost', value: 'cancelar' },
      {
        label: this.guardando() ? 'Guardando…' : 'Guardar cambios',
        role: 'primary',
        value: 'guardar',
        disabled: this.guardando() || !this.cambios() || !!this.errorNombreEdicion(),
      },
    ];
  });

  constructor() {
    effect(() => {
      this.modo();
      this.usuario();
      untracked(() => {
        this.resetFormulario();
        this.formTocado.set(false);
      });
    });
  }

  etiquetaPerfil(idPerfil: number | null): string {
    return nombrePerfil(this.perfiles(), idPerfil);
  }

  etiquetaRol(rolBase: string | null | undefined): string {
    return rolBase ? etiquetaRolBase(rolBase) : 'Sin definir';
  }

  etiquetaEstado(usuario: UsuarioErp): string {
    return etiquetaEstadoUsuario(usuario);
  }

  resumenAcceso(usuario: UsuarioErp): string {
    return resumenAccesoUsuario(usuario);
  }

  formatearFecha(iso: string | null): string {
    return iso ? new Date(iso).toLocaleString('es-CL') : '—';
  }

  textoTiempoRelativo(iso: string | null): string {
    return tiempoRelativo(iso);
  }

  mostrarError(campo: 'email' | 'nombre' | 'password' | 'idPerfil' | 'general'): string | null {
    if (!this.formTocado()) return null;
    return this.validacionCrear().errores[campo];
  }

  generarPassword(): void {
    this.password.set(generarPasswordTemporal());
    this.formTocado.set(true);
  }

  marcarTocado(): void {
    this.formTocado.set(true);
  }

  onAccionModal(valor: string): void {
    switch (valor) {
      case 'cancelar':
        this.cerrar.emit();
        break;
      case 'crear':
        this.emitirCrear();
        break;
      case 'guardar':
        this.emitirGuardarCambios();
        break;
      case 'desactivar':
        this.desactivar.emit();
        break;
      case 'reactivar':
        this.reactivar.emit();
        break;
      default:
        break;
    }
  }

  emitirCrear(): void {
    this.formTocado.set(true);
    const idPerfil = this.idPerfil();
    // Enter en el formulario llega aquí sin pasar por el botón.
    if (this.guardando() || !this.puedeCrear() || idPerfil == null) return;
    this.crear.emit({
      email: this.email().trim().toLowerCase(),
      nombre: this.nombre().trim(),
      password: this.password(),
      idPerfil,
    });
  }

  emitirGuardarCambios(): void {
    const cambios = this.cambios();
    if (this.guardando() || !cambios || this.errorNombreEdicion()) return;
    this.guardarCambios.emit(cambios);
  }

  private resetFormulario(): void {
    if (this.modo() === 'crear') {
      this.email.set('');
      this.nombre.set('');
      this.password.set('');
      this.idPerfil.set(this.perfilesActivos()[0]?.idPerfil ?? null);
      return;
    }
    const u = this.usuario();
    this.email.set(u?.email ?? '');
    this.nombre.set(u?.nombre ?? '');
    this.password.set('');
    this.idPerfil.set(u?.idPerfil ?? this.perfilesActivos()[0]?.idPerfil ?? null);
  }
}
