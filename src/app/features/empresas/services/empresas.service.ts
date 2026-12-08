import { Injectable, inject } from '@angular/core';

import { parseRut } from '../../empleados/utils/empleado-rut';
import { EmpresasRepository } from '../data-access/empresas.repository';
import type { EmpresaDetalle, EmpresaFormPayload, EmpresaListadoFila, OrganismoMutualCatalogo } from '../models/empresa.model';
import { leerRutValido, validarEmpresaForm } from '../rules/empresa-form.rules';
import { comunaOficial, regionDeComuna } from '../rules/empresa-ubicacion.rules';

@Injectable({ providedIn: 'root' })
export class EmpresasService {
  private readonly repository = inject(EmpresasRepository);

  listar(): Promise<EmpresaListadoFila[]> {
    return this.repository.listar();
  }

  obtenerPorId(idEmpresa: number): Promise<EmpresaDetalle | null> {
    return this.repository.obtenerPorId(idEmpresa);
  }

  listarOrganismosMutual(): Promise<OrganismoMutualCatalogo[]> {
    return this.repository.listarOrganismosMutual();
  }

  async guardar(
    idEmpresa: number | null,
    payload: EmpresaFormPayload,
    rutCompleto: string,
    rutRepresentante = '',
  ): Promise<EmpresaDetalle> {
    const validacion = validarEmpresaForm(payload, rutCompleto, rutRepresentante);
    if (!validacion.valido) {
      throw new Error(validacion.errores[0] ?? 'Revise los datos de la empresa.');
    }
    const normalizado = this.normalizarPayload(payload, rutCompleto, rutRepresentante);

    if (idEmpresa == null) {
      return this.repository.crear(normalizado);
    }
    return this.repository.actualizar(idEmpresa, normalizado);
  }

  private normalizarPayload(payload: EmpresaFormPayload, rutCompleto: string, rutRepresentante: string): EmpresaFormPayload {
    const parsed = parseRut(rutCompleto);
    const representante = leerRutValido(rutRepresentante);
    const comuna = comunaOficial(payload.comuna) ?? payload.comuna;
    return {
      ...payload,
      rut: parsed.rut,
      dv: parsed.dv,
      razonSocial: payload.razonSocial.trim(),
      representanteLegalRut: representante?.rut ?? null,
      representanteLegalDv: representante?.dv ?? null,
      comuna,
      // La región sale de la comuna, para que no quede una combinación imposible.
      region: regionDeComuna(comuna) ?? payload.region,
    };
  }
}
