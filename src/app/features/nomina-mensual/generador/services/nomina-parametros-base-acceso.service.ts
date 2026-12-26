import { Injectable, inject } from '@angular/core';

import { NominaMensualCapabilitiesService } from '../../services/nomina-mensual-capabilities.service';
import type {
  AccionPrincipalShellParametros,
  PermisosRecargaBaseParametros,
} from '../models/nomina-parametros-base-acceso.models';
import {
  resolverAccionPrincipalShellParametros,
  resolverPermisosRecargaBase,
} from '../rules/nomina-parametros-base-acceso.rules';

@Injectable({ providedIn: 'root' })
export class NominaParametrosBaseAccesoService {
  private readonly nominaCapabilities = inject(NominaMensualCapabilitiesService);

  esAdmin(): boolean {
    return this.nominaCapabilities.esAdmin();
  }

  resolverPermisos(): PermisosRecargaBaseParametros {
    return resolverPermisosRecargaBase(this.esAdmin());
  }

  resolverAccionShellParametros(input: {
    hayBaseGuardada: boolean;
    validando: boolean;
    loading: boolean;
    hayDiferencias?: boolean;
  }): AccionPrincipalShellParametros {
    return resolverAccionPrincipalShellParametros(input);
  }
}
