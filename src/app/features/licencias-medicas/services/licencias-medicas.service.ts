import { Injectable, inject } from '@angular/core';

import { LicenciasMedicasRepository } from '../data-access/licencias-medicas.repository';
import type {
  GuardarLicenciaMedicaInput,
  LicenciaMedica,
  LicenciaMedicaIngresoCorreo,
  NovedadDeLicencia,
} from '../models/licencia-medica.model';

@Injectable({ providedIn: 'root' })
export class LicenciasMedicasService {
  private readonly repository = inject(LicenciasMedicasRepository);

  listar(filtros?: {
    estado?: string | null;
    desde?: string | null;
    hasta?: string | null;
    terminaDesde?: string | null;
  }): Promise<LicenciaMedica[]> {
    return this.repository.listar(filtros);
  }

  obtener(idLicencia: number): Promise<LicenciaMedica | null> {
    return this.repository.obtener(idLicencia);
  }

  guardar(input: GuardarLicenciaMedicaInput): Promise<LicenciaMedica> {
    return this.repository.guardar(input);
  }

  confirmar(idLicencia: number): Promise<LicenciaMedica> {
    return this.repository.confirmar(idLicencia);
  }

  marcarVinculadaNomina(idLicencia: number): Promise<LicenciaMedica> {
    return this.repository.marcarVinculadaNomina(idLicencia);
  }

  obtenerIngreso(idIngreso: number): Promise<LicenciaMedicaIngresoCorreo | null> {
    return this.repository.obtenerIngreso(idIngreso);
  }

  listarNovedadesVigentes(idLicencia: number): Promise<NovedadDeLicencia[]> {
    return this.repository.listarNovedadesVigentes(idLicencia);
  }
}
