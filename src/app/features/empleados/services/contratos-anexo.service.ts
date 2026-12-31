import { Injectable, inject } from '@angular/core';

import { ContratosAnexoRepository } from '../data-access/contratos-anexo.repository';
import type { AnexoEmitido, DatosAnexo, VistaAnexo } from '../models/contrato-anexo.model';
import type { HojaContrato } from '../models/contrato-documento.model';
import { DocumentosTrabajadorService } from './documentos-trabajador.service';

@Injectable({ providedIn: 'root' })
export class ContratosAnexoService {
  private readonly repository = inject(ContratosAnexoRepository);
  private readonly documentos = inject(DocumentosTrabajadorService);

  listar(idPersona: number): Promise<AnexoEmitido[]> {
    return this.repository.listar(idPersona);
  }

  /** Solo si es de esa persona y de ese contrato, y no está anulado. */
  async buscar(idPersona: number, idContrato: number, id: number): Promise<AnexoEmitido> {
    const anexo = (await this.repository.listar(idPersona)).find(
      (otro) => otro.id === id && otro.idContrato === idContrato,
    );
    if (!anexo) throw new Error('No se encontró el anexo. Puede que esté anulado.');
    return anexo;
  }

  hoja(id: number): Promise<HojaContrato> {
    return this.repository.hoja(id);
  }

  vista(idContrato: number, datos: DatosAnexo | null): Promise<VistaAnexo> {
    return this.repository.vista(idContrato, datos);
  }

  emitir(idContrato: number, datos: DatosAnexo): Promise<number> {
    return this.repository.emitir(idContrato, datos);
  }

  anular(id: number, motivo: string): Promise<void> {
    return this.repository.anular(id, motivo);
  }

  registrar(id: number, registrado: boolean): Promise<void> {
    return this.repository.registrar(id, registrado);
  }

  /** Queda entre los documentos de la persona y unida al anexo. */
  async guardarFirmada({ id, idPersona, numero }: AnexoEmitido, archivo: File): Promise<void> {
    const documento = await this.documentos.agregar(idPersona, {
      archivo,
      tipo: 'anexo',
      detalle: `Anexo N° ${numero} firmado`,
      venceEl: null,
    });
    try {
      await this.repository.firmar(id, documento.id);
    } catch (error: unknown) {
      // Sin la unión, el anexo seguiría por firmar con una copia suelta: se repite entero.
      await this.documentos.eliminar(documento).catch(() => undefined);
      throw error;
    }
  }
}
