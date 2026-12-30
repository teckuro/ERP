import { Injectable, inject } from '@angular/core';

import { ContratosDocumentoRepository } from '../data-access/contratos-documento.repository';
import type {
  ContratoEmitido,
  DatosContrato,
  HojaContrato,
  VistaContrato,
} from '../models/contrato-documento.model';
import { DocumentosTrabajadorService } from './documentos-trabajador.service';

@Injectable({ providedIn: 'root' })
export class ContratosDocumentoService {
  private readonly repository = inject(ContratosDocumentoRepository);
  private readonly documentos = inject(DocumentosTrabajadorService);

  listar(idPersona: number): Promise<ContratoEmitido[]> {
    return this.repository.listar(idPersona);
  }

  async delContrato(idPersona: number, idContrato: number): Promise<ContratoEmitido | null> {
    const emitidos = await this.repository.listar(idPersona);
    return emitidos.find((emitido) => emitido.idContrato === idContrato) ?? null;
  }

  hoja(id: number): Promise<HojaContrato> {
    return this.repository.hoja(id);
  }

  vista(idContrato: number, datos: DatosContrato | null): Promise<VistaContrato> {
    return this.repository.vista(idContrato, datos);
  }

  emitir(idContrato: number, datos: DatosContrato): Promise<number> {
    return this.repository.emitir(idContrato, datos);
  }

  anular(id: number, motivo: string): Promise<void> {
    return this.repository.anular(id, motivo);
  }

  registrar(id: number, registrado: boolean): Promise<void> {
    return this.repository.registrar(id, registrado);
  }

  /** Queda entre los documentos de la persona y unida al contrato. */
  async guardarFirmada({ id, idPersona, numero }: ContratoEmitido, archivo: File): Promise<void> {
    const documento = await this.documentos.agregar(idPersona, {
      archivo,
      tipo: 'contrato',
      detalle: `Contrato N° ${numero} firmado`,
      venceEl: null,
    });
    try {
      await this.repository.firmar(id, documento.id);
    } catch (error: unknown) {
      // Sin la unión, el contrato seguiría por firmar con una copia suelta: se repite entero.
      await this.documentos.eliminar(documento).catch(() => undefined);
      throw error;
    }
  }
}
