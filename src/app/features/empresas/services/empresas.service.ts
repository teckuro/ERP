import { Injectable, inject } from '@angular/core';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { parseRut } from '../../empleados/utils/empleado-rut';
import { resolveEmpresaMutualSnapshot } from '../../nomina-mensual/rules/proceso-mensual-empresa-ley16744.rules';
import {
  normalizarMetodoDescuentoAusencias,
  type MetodoDescuentoAusencias,
} from '../../nomina-mensual/rules/proceso-mensual-motor-entradas.rules';
import { EmpresasRepository } from '../data-access/empresas.repository';
import type { EmpresaDetalle, EmpresaFormPayload, EmpresaListadoFila, OrganismoMutualCatalogo } from '../models/empresa.model';
import { leerRutValido, validarEmpresaForm } from '../rules/empresa-form.rules';
import { comunaOficial, regionDeComuna } from '../rules/empresa-ubicacion.rules';

/** Datos de la empresa que usa el cálculo y que Parámetros muestra en solo lectura. */
export interface DatosLaboralesEmpresaPeriodo {
  /** Organismo Ley 16.744 vigente en el período; null si la empresa no aplica o no está vigente. */
  idMutual: number | null;
  metodoDescuentoAusencias: MetodoDescuentoAusencias;
}

@Injectable({ providedIn: 'root' })
export class EmpresasService {
  private readonly repository = inject(EmpresasRepository);
  private readonly empresaActiva = inject(EmpresaActivaService);

  listar(): Promise<EmpresaListadoFila[]> {
    return this.repository.listar();
  }

  obtenerPorId(idEmpresa: number): Promise<EmpresaDetalle | null> {
    return this.repository.obtenerPorId(idEmpresa);
  }

  listarOrganismosMutual(): Promise<OrganismoMutualCatalogo[]> {
    return this.repository.listarOrganismosMutual();
  }

  /**
   * Organismo de la Ley 16.744 (mutual o ISL) de la empresa activa vigente en el período.
   * Es la misma fuente que usa el cálculo de nómina. Null si la empresa no aplica o no está vigente.
   */
  async obtenerIdMutualEmpresaActiva(periodo: string): Promise<number | null> {
    const empresa = await this.empresaActiva.asegurarCargada();
    if (!empresa) {
      return null;
    }
    const datos = await this.repository.obtenerDatosLey16744(empresa.idEmpresa);
    return resolveEmpresaMutualSnapshot(datos, periodo)?.idOrganismoAdministradorLey16744 ?? null;
  }

  /** Mutual vigente y método de ausencias de la empresa activa (los mismos que usa el cálculo). */
  async obtenerDatosLaboralesEmpresaActiva(periodo: string): Promise<DatosLaboralesEmpresaPeriodo | null> {
    const empresa = await this.empresaActiva.asegurarCargada();
    if (!empresa) {
      return null;
    }
    const [datos, metodo] = await Promise.all([
      this.repository.obtenerDatosLey16744(empresa.idEmpresa),
      this.repository.obtenerMetodoDescuentoAusencias(empresa.idEmpresa),
    ]);
    return {
      idMutual: resolveEmpresaMutualSnapshot(datos, periodo)?.idOrganismoAdministradorLey16744 ?? null,
      metodoDescuentoAusencias: normalizarMetodoDescuentoAusencias(metodo),
    };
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
