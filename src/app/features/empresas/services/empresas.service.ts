import { Injectable, inject } from '@angular/core';

import { parseRut } from '../../empleados/utils/empleado-rut';
import { resolveEmpresaMutualSnapshot } from '../../nomina-mensual/rules/proceso-mensual-empresa-ley16744.rules';
import { EmpresasRepository } from '../data-access/empresas.repository';
import type { EmpresaDetalle, EmpresaFormPayload, EmpresaListadoFila, OrganismoMutualCatalogo, ReglasCalculoEmpresa } from '../models/empresa.model';
import { leerRutValido, mapDetalleToFormPayload, validarEmpresaForm } from '../rules/empresa-form.rules';
import { comunaOficial, regionDeComuna } from '../rules/empresa-ubicacion.rules';

@Injectable({ providedIn: 'root' })
export class EmpresasService {
  private readonly repository = inject(EmpresasRepository);

  listar(): Promise<EmpresaListadoFila[]> {
    return this.repository.listar();
  }

  /** Cuántos trabajadores activos tiene cada empresa. Si no se puede contar, no aparece. */
  async contarTrabajadores(idsEmpresa: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const conteos = await Promise.all(
      idsEmpresa.map(async (id) => {
        const cantidad = await this.repository.contarTrabajadores(id).catch(() => null);
        return [id, cantidad] as const;
      }),
    );
    return new Map(conteos.filter((par): par is [number, number] => par[1] !== null));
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

  /** La comuna es lo único que el Libro de remuneraciones pide de la empresa. */
  async cambiarComuna(idEmpresa: number, comuna: string): Promise<void> {
    const empresa = await this.repository.obtenerPorId(idEmpresa);
    if (!empresa) throw new Error('No se encontró la empresa.');
    const { rut, dv, representanteLegalRut, representanteLegalDv } = empresa;
    await this.guardar(
      idEmpresa,
      { ...mapDetalleToFormPayload(empresa), comuna },
      `${rut}-${dv}`,
      representanteLegalRut ? `${representanteLegalRut}-${representanteLegalDv ?? ''}` : '',
    );
  }

  /** Lo que el cálculo de la nómina lee de la empresa: mutual, su tasa y las ausencias. */
  cambiarReglasCalculo(idEmpresa: number, reglas: ReglasCalculoEmpresa): Promise<void> {
    return this.repository.actualizarReglasCalculo(idEmpresa, reglas);
  }

  /** Mutual de la empresa vigente en el período, con la misma regla que usa el cálculo. */
  async obtenerIdMutual(idEmpresa: number, periodo: string): Promise<number | null> {
    const datos = await this.repository.obtenerDatosLey16744(idEmpresa);
    return resolveEmpresaMutualSnapshot(datos, periodo)?.idOrganismoAdministradorLey16744 ?? null;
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
