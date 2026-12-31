import { computed, inject, Injectable, signal } from '@angular/core';

import { limpiarAlCambiarUsuario } from './limpiar-al-cambiar-usuario';
import type { User } from '@supabase/supabase-js';

import { normalizarPlan, type PlanEmpresa } from '../plan-empresa/plan-empresa.rules';
import { PlanEmpresaStore } from '../plan-empresa/plan-empresa.store';
import { injectSupabase } from '../services/supabase.service';
import { AuthService } from './auth.service';
import {
  combinarPermisosPerfil,
  normalizarPermisosFinos,
  permisosDueno,
  permisosPorDefectoDesdeRol,
  permisosSegunPlan,
  type PermisosFinosPerfil,
  type PermisosPorModulo,
} from './erp-permisos-modulos.rules';
import {
  MENSAJE_SIN_PERMISO_ADMIN_NOMINA,
  MENSAJE_SOLO_LECTURA_NOMINA,
  type PermisosNominaMensual,
  type RolRemuneracionesLogico,
} from './erp-rol-remuneraciones.models';
import {
  resolverPermisosNominaMensual,
  resolverRolRemuneracionesDesdeClaims,
} from './erp-permisos-remuneraciones.rules';

export function resolverRolRemuneracionesDesdeUser(user: User | null): RolRemuneracionesLogico {
  if (!user) return 'sin_sesion';
  const appMeta = user.app_metadata as Record<string, unknown> | undefined;
  return resolverRolRemuneracionesDesdeClaims({
    autenticado: true,
    appMetadataRole: appMeta?.['role'] ?? appMeta?.['rol'],
  });
}

/** Lo asigna solo el servidor (SEC-07). Se exige el booleano, no un texto parecido. */
function esDuenoErp(user: User | null): boolean {
  return (user?.app_metadata as Record<string, unknown> | undefined)?.['dueno_erp'] === true;
}

function tienePerfilAsignado(user: User | null): boolean {
  const idPerfil = (user?.app_metadata as Record<string, unknown> | undefined)?.['id_perfil'];
  return idPerfil != null && String(idPerfil).trim() !== '';
}

/** Perfil según la base. `null` = cargado, pero la persona no tiene un perfil vigente. */
interface PerfilVigente {
  rol: RolRemuneracionesLogico;
  permisos: PermisosFinosPerfil;
}

@Injectable({ providedIn: 'root' })
export class ErpPermisosRemuneracionesService {
  private readonly auth = inject(AuthService);
  private readonly supabase = injectSupabase();
  private readonly planEmpresa = inject(PlanEmpresaStore);

  /** `undefined` = sin cargar; `null` = sin perfil vigente en la base. */
  private readonly perfilState = signal<PerfilVigente | null | undefined>(undefined);
  private readonly errorCargaState = signal(false);
  private cargaPerfilPromise: Promise<void> | null = null;

  // El perfil es del usuario: no se hereda entre sesiones.
  private readonly generacionSesion = limpiarAlCambiarUsuario(() => {
    this.perfilState.set(undefined);
    this.errorCargaState.set(false);
    this.cargaPerfilPromise = null;
    this.planEmpresa.plan.set(null);
  });

  /** No se pudo consultar el perfil: se trabaja sin permisos hasta lograrlo. */
  readonly errorCarga = this.errorCargaState.asReadonly();

  /**
   * Nivel de acceso vigente. Manda el perfil que informa la base; el rol del token solo
   * vale para quien no tiene un perfil asignado. Con perfil asignado y sin confirmar
   * (cargando, con error o inactivo) no hay acceso: se falla cerrado.
   */
  readonly rol = computed<RolRemuneracionesLogico>(() => {
    const user = this.auth.currentUser();
    if (!user) return 'sin_sesion';
    const perfil = this.perfilState();
    if (perfil) return perfil.rol;
    return tienePerfilAsignado(user) ? 'sin_acceso' : resolverRolRemuneracionesDesdeUser(user);
  });

  /** Permisos por módulo: los del nivel de acceso, con los ajustes del perfil encima (ADMIN-01). */
  readonly permisosModulos = computed<PermisosPorModulo>(() => {
    const rol = this.rol();
    const base = permisosPorDefectoDesdeRol(rol);
    // Sin acceso, un ajuste del perfil tampoco lo otorga.
    return rol === 'sin_acceso' || rol === 'sin_sesion'
      ? base
      : permisosDueno(
          permisosSegunPlan(
            combinarPermisosPerfil(base, this.perfilState()?.permisos),
            this.planEmpresa.plan(),
          ),
          esDuenoErp(this.auth.currentUser()),
        );
  });

  /** Carga el perfil una vez por sesión. Si falla, la siguiente llamada reintenta. */
  async asegurarPermisosPerfil(): Promise<void> {
    if (this.perfilState() !== undefined) return;
    if (this.cargaPerfilPromise) return this.cargaPerfilPromise;

    const generacion = this.generacionSesion();
    const carga = (async () => {
      let perfil: PerfilVigente | null | undefined;
      const plan = this.leerPlan();
      try {
        const { data, error } = await this.supabase.rpc('obtener_perfil_acceso_actual');
        if (!error) {
          const fila = (data ?? [])[0];
          perfil = fila
            ? {
                rol: resolverRolRemuneracionesDesdeClaims({ appMetadataRole: fila.rol_base }),
                permisos: normalizarPermisosFinos(fila.permisos),
              }
            : null;
        }
      } catch {
        /* Red caída: queda sin cargar y se avisa con errorCarga. */
      }
      const planVigente = await plan;
      if (generacion !== this.generacionSesion()) return;
      this.planEmpresa.plan.set(planVigente);
      this.perfilState.set(perfil);
      this.errorCargaState.set(perfil === undefined);
      this.cargaPerfilPromise = null;
    })();
    this.cargaPerfilPromise = carga;
    return carga;
  }

  /** Si no se puede leer, la app muestra todo y la base rechaza lo que el plan no incluye. */
  private async leerPlan(): Promise<PlanEmpresa | null> {
    try {
      const { data, error } = await this.supabase.rpc('plan_actual');
      return error ? null : normalizarPlan(data);
    } catch {
      return null;
    }
  }

  readonly permisosNomina = computed<PermisosNominaMensual>(() =>
    resolverPermisosNominaMensual(this.rol(), this.permisosModulos()),
  );

  readonly esAdministradorRemuneraciones = computed(
    () => this.permisosNomina().puedeEliminarNomina,
  );

  /** Ve módulos, pero no edita ninguno. */
  readonly esSoloConsulta = computed(() => {
    const modulos = Object.values(this.permisosModulos());
    return modulos.some((m) => m.ver) && !modulos.some((m) => m.editar);
  });

  readonly puedeEscribirNomina = computed(() => this.permisosNomina().puedeEditarNomina);

  exigirPermisoAdminNomina(): void {
    if (!this.permisosNomina().puedeEliminarNomina) {
      throw new Error(MENSAJE_SIN_PERMISO_ADMIN_NOMINA);
    }
  }

  exigirPermisoEscrituraNomina(): void {
    if (!this.permisosNomina().puedeEditarNomina) {
      throw new Error(MENSAJE_SOLO_LECTURA_NOMINA);
    }
  }

  exigirPermisoRecargaParametrosBase(): void {
    if (!this.permisosNomina().puedeRecargarParametrosBase) {
      throw new Error(MENSAJE_SIN_PERMISO_ADMIN_NOMINA);
    }
  }
}
