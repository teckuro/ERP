import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { ContratoConTermino, TipoContrato } from '../models/vencimiento.model';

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
      nombre: [fila.persona.nombres, fila.persona.apellido_paterno, fila.persona.apellido_materno]
        .filter(Boolean)
        .join(' '),
      fechaTermino: fila.fecha_termino,
      tipo: fila.codigo_tipo_contrato,
    }));
  }
}
