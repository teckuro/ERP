import { inject, Injectable } from '@angular/core';

import { filasSaldo, saldoDe } from '../../vacaciones/presenters/vacaciones-vista.presenter';
import { redondearDias } from '../../vacaciones/rules/saldo-vacaciones.rules';
import { VacacionesService } from '../../vacaciones/services/vacaciones.service';
import {
  mapCertificado,
  mapCertificadoEmitido,
  mapTrabajadorCertificable,
} from '../data-access/certificados.mapper';
import { CertificadosRepository } from '../data-access/certificados.repository';
import type {
  Certificado,
  CertificadoEmitido,
  PedidoCertificado,
  SaldoCertificado,
  TrabajadorCertificable,
} from '../models/certificado.model';

@Injectable({ providedIn: 'root' })
export class CertificadosService {
  private readonly repository = inject(CertificadosRepository);
  private readonly vacaciones = inject(VacacionesService);

  async listar(): Promise<Certificado[]> {
    return (await this.repository.listar()).map(mapCertificado);
  }

  contar(): Promise<number> {
    return this.repository.contar();
  }

  async obtener(id: number): Promise<CertificadoEmitido> {
    return mapCertificadoEmitido(await this.repository.obtener(id));
  }

  async trabajadores(hoy: string): Promise<TrabajadorCertificable[]> {
    return (await this.repository.listarContratos(hoy))
      .map((fila) => mapTrabajadorCertificable(fila, hoy))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || b.inicio.localeCompare(a.inicio));
  }

  /** El saldo a la fecha, con las reglas de Vacaciones. */
  async saldo(idContrato: number, hoy: string): Promise<SaldoCertificado> {
    const { personas, solicitudes } = await this.vacaciones.cargarPersona(idContrato, hoy);
    const persona = personas.find((p) => p.idContrato === idContrato);
    if (!persona) throw new Error('No se pudo leer el saldo de vacaciones de esta persona.');
    return {
      dias: Math.max(0, redondearDias(saldoDe(persona, solicitudes, hoy).saldo)),
      faltaSaldo: filasSaldo([persona], solicitudes, hoy)[0].situacion === 'sin-saldo',
    };
  }

  emitir(pedido: PedidoCertificado): Promise<number> {
    return this.repository.emitir(pedido);
  }
}
