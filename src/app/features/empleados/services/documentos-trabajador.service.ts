import { Injectable, inject } from '@angular/core';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { DocumentosTrabajadorRepository } from '../data-access/documentos-trabajador.repository';
import {
  FORMATOS_DOCUMENTO,
  type CambioDocumento,
  type DocumentoTrabajador,
  type FormatoDocumento,
  type NuevoDocumento,
} from '../models/documento-trabajador.model';
import {
  BYTES_FIRMA,
  formatoPorContenido,
  problemaArchivo,
} from '../rules/documento-trabajador.rules';

/** Lo justo para volver a encontrarlo. */
export type DocumentoGuardado = Pick<DocumentoTrabajador, 'id' | 'ruta'>;

@Injectable({ providedIn: 'root' })
export class DocumentosTrabajadorService {
  private readonly repository = inject(DocumentosTrabajadorRepository);
  private readonly empresaActiva = inject(EmpresaActivaService);

  listar(idPersona: number): Promise<DocumentoTrabajador[]> {
    return this.repository.listar(idPersona);
  }

  historico(idPersona: number): Promise<CambioDocumento[]> {
    return this.repository.historico(idPersona);
  }

  enlace(ruta: string): Promise<string> {
    return this.repository.enlace(ruta);
  }

  /** Por qué no se puede guardar el archivo, o `''`. */
  async revisarArchivo(archivo: File): Promise<string> {
    return problemaArchivo(archivo.size, await this.formato(archivo));
  }

  async agregar(idPersona: number, nuevo: NuevoDocumento): Promise<DocumentoGuardado> {
    const formato = await this.formato(nuevo.archivo);
    const problema = problemaArchivo(nuevo.archivo.size, formato);
    if (problema || !formato) throw new Error(problema);
    const idEmpresa = this.empresaActiva.resolverIdEmpresaDesdeJwt();
    if (idEmpresa === null) throw new Error('Su sesión no tiene empresa asignada.');

    // Sin nombre ni RUT: la ruta aparece en el enlace.
    const nombre = `${crypto.randomUUID()}.${FORMATOS_DOCUMENTO[formato]}`;
    const ruta = `${idEmpresa}/${idPersona}/${nombre}`;
    await this.repository.subir(ruta, nuevo.archivo, formato);
    try {
      return { id: await this.repository.registrar(ruta, nuevo), ruta };
    } catch (error: unknown) {
      // Un archivo sin registro no se ve en ninguna parte: no se deja guardado.
      await this.repository.borrarArchivo(ruta).catch(() => undefined);
      throw error;
    }
  }

  /** Primero el archivo: si lo segundo falla, el documento sigue en la lista para repetirlo. */
  async eliminar({ id, ruta }: DocumentoGuardado): Promise<void> {
    await this.repository.borrarArchivo(ruta);
    await this.repository.eliminarRegistro(id);
  }

  private async formato(archivo: File): Promise<FormatoDocumento | null> {
    return formatoPorContenido(new Uint8Array(await archivo.slice(0, BYTES_FIRMA).arrayBuffer()));
  }
}
