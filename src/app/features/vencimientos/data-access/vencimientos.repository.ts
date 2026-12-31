import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type {
  AnexoPorFirmar,
  ContratoConTermino,
  ContratoPorCrear,
  ContratoPorFirmar,
  FiniquitoDeContrato,
  TipoContrato,
} from '../models/vencimiento.model';

const SELECT_CONTRATO = `
  id_contrato,
  id_persona,
  fecha_termino,
  codigo_tipo_contrato,
  persona:persona!inner(nombres, apellido_paterno, apellido_materno)
`;

interface ContratoFila {
  id_contrato: number;
  id_persona: number;
  fecha_termino: string | null;
  codigo_tipo_contrato: TipoContrato | null;
  persona: {
    nombres: string | null;
    apellido_paterno: string | null;
    apellido_materno: string | null;
  };
}

interface PorFirmarFila {
  id_contrato_documento: number;
  numero: number;
  id_contrato: number;
  id_persona: number;
  firmar_hasta: string;
  fecha: string;
  id_documento_firmado: number | null;
  persona: ContratoFila['persona'];
}

interface AnexoFila extends Omit<PorFirmarFila, 'id_contrato_documento' | 'firmar_hasta'> {
  id_contrato_anexo: number;
  rige: string;
}

interface PorCrearFila {
  id_contrato: number;
  id_persona: number;
  fecha_inicio: string;
  fecha_termino: string | null;
  codigo_tipo_contrato: TipoContrato | null;
  emitidos: { anulado_en: string | null }[];
  persona: ContratoFila['persona'] & { documentos: { tipo: string }[] };
}

interface FiniquitoFila {
  id_contrato: number;
  estado: string;
  plazo_pago: string;
  contrato: { persona: ContratoFila['persona'] | null } | null;
}

const nombreDe = (persona: ContratoFila['persona'] | null | undefined): string =>
  [persona?.nombres, persona?.apellido_paterno, persona?.apellido_materno]
    .filter(Boolean)
    .join(' ');

@Injectable({ providedIn: 'root' })
export class VencimientosRepository {
  private readonly supabase = injectSupabase();

  /**
   * Contratos de trabajo de personas activas sin término o con término desde `desde`. Los que no
   * tienen término sirven para saber que un plazo anterior ya fue reemplazado.
   */
  async listarContratos(desde: string): Promise<ContratoConTermino[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('contrato')
        .select(SELECT_CONTRATO)
        .eq('relacion_laboral', 'CONTRATO')
        .eq('persona.estado', 'ACTIVO')
        .or('estado.is.null,estado.neq.TERMINADO')
        .or(`fecha_termino.is.null,fecha_termino.gte.${desde}`)
        .order('id_contrato')
        .range(primera, ultima)
        .returns<ContratoFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los contratos');
    return data.map((fila) => ({
      idContrato: fila.id_contrato,
      idPersona: fila.id_persona,
      nombre: nombreDe(fila.persona),
      fechaTermino: fila.fecha_termino,
      tipo: fila.codigo_tipo_contrato,
    }));
  }

  /** Personas activas que ingresaron desde `desde` y no tienen contrato emitido ni guardado. */
  async listarPorCrear(desde: string): Promise<ContratoPorCrear[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('contrato')
        .select(
          'id_contrato, id_persona, fecha_inicio, fecha_termino, codigo_tipo_contrato, emitidos:contrato_documento(anulado_en), persona:persona!inner(nombres, apellido_paterno, apellido_materno, documentos:documento_trabajador(tipo))',
        )
        .eq('relacion_laboral', 'CONTRATO')
        .eq('persona.estado', 'ACTIVO')
        .or('estado.is.null,estado.neq.TERMINADO')
        // El de casa particular todavía no se crea aquí.
        .or('codigo_tipo_contrato.is.null,codigo_tipo_contrato.neq.CASA_PARTICULAR')
        .gte('fecha_inicio', desde)
        .order('id_contrato')
        .range(primera, ultima)
        .returns<PorCrearFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los contratos por crear');
    return data
      .filter(
        ({ emitidos, persona }) =>
          emitidos.every(({ anulado_en }) => anulado_en !== null) &&
          persona.documentos.every(({ tipo }) => tipo !== 'contrato'),
      )
      .map((fila) => ({
        idContrato: fila.id_contrato,
        idPersona: fila.id_persona,
        nombre: nombreDe(fila.persona),
        tipo: fila.codigo_tipo_contrato,
        fechaInicio: fila.fecha_inicio,
        fechaTermino: fila.fecha_termino,
      }));
  }

  /** Emitidos a los que les falta la copia firmada o el registro en la DT. */
  async listarPorFirmar(): Promise<ContratoPorFirmar[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('contrato_documento')
        .select(
          'id_contrato_documento, numero, id_contrato, id_persona, firmar_hasta, fecha, id_documento_firmado, persona:persona!inner(nombres, apellido_paterno, apellido_materno)',
        )
        .is('anulado_en', null)
        .or('id_documento_firmado.is.null,registrado_el.is.null')
        .eq('persona.estado', 'ACTIVO')
        .order('id_contrato_documento')
        .range(primera, ultima)
        .returns<PorFirmarFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los contratos por firmar');
    return data.map((fila) => ({
      id: fila.id_contrato_documento,
      numero: fila.numero,
      idContrato: fila.id_contrato,
      idPersona: fila.id_persona,
      nombre: nombreDe(fila.persona),
      firmarHasta: fila.firmar_hasta,
      firmado: fila.id_documento_firmado !== null,
      fecha: fila.fecha,
    }));
  }

  /** Anexos emitidos a los que les falta la copia firmada o el registro en la DT. */
  async listarAnexos(): Promise<AnexoPorFirmar[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('contrato_anexo')
        .select(
          'id_contrato_anexo, numero, id_contrato, id_persona, rige, fecha, id_documento_firmado, persona:persona!inner(nombres, apellido_paterno, apellido_materno)',
        )
        .is('anulado_en', null)
        .or('id_documento_firmado.is.null,registrado_el.is.null')
        .eq('persona.estado', 'ACTIVO')
        .order('id_contrato_anexo')
        .range(primera, ultima)
        .returns<AnexoFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los anexos por firmar');
    return data.map((fila) => ({
      id: fila.id_contrato_anexo,
      numero: fila.numero,
      idContrato: fila.id_contrato,
      idPersona: fila.id_persona,
      nombre: nombreDe(fila.persona),
      rige: fila.rige,
      firmado: fila.id_documento_firmado !== null,
      fecha: fila.fecha,
    }));
  }

  async listarFiniquitos(): Promise<FiniquitoDeContrato[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('finiquito_contrato')
        .select(
          'id_contrato, estado, plazo_pago, contrato:contrato(persona:persona(nombres, apellido_paterno, apellido_materno))',
        )
        .neq('estado', 'anulado')
        .order('id_finiquito')
        .range(primera, ultima)
        .returns<FiniquitoFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los finiquitos');
    return data.map((fila) => ({
      idContrato: fila.id_contrato,
      nombre: nombreDe(fila.contrato?.persona),
      plazoPago: fila.plazo_pago,
      pagado: fila.estado === 'pagado',
    }));
  }
}
