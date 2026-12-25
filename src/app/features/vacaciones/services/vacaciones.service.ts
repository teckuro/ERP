import { inject, Injectable } from '@angular/core';

import {
  mapFeriado,
  mapPersona,
  mapSolicitud,
  sumarDiasEfectivos,
  type ContratoRow,
  type DatosRow,
  type FeriadoRow,
  type SolicitudRow,
} from '../data-access/vacaciones.mapper';
import { VacacionesRepository } from '../data-access/vacaciones.repository';
import type {
  CambioDatos,
  DatosVacaciones,
  NuevoFeriado,
  RegistroVacaciones,
  RespuestaSolicitud,
  ResultadoRegistro,
  RevisionServidor,
  SucursalVacaciones,
} from '../models/vacaciones.model';
import { hoyEnSantiago } from '../presenters/vacaciones-vista.presenter';

@Injectable({ providedIn: 'root' })
export class VacacionesService {
  private readonly repository = inject(VacacionesRepository);

  async cargar(hoy: string): Promise<DatosVacaciones> {
    const [contratos, datos, solicitudes, feriados, sucursales] = await Promise.all([
      this.repository.listarContratos(hoy),
      this.repository.listarDatos(),
      this.repository.listarSolicitudes(),
      this.repository.listarFeriados(),
      this.repository.listarSucursales(),
    ]);
    return this.unir(contratos, datos, solicitudes, feriados, sucursales);
  }

  /** Lo de un solo contrato (y los feriados), para la ficha: sin traer toda la empresa. */
  async cargarPersona(
    idContrato: number,
    vigenteAl = hoyEnSantiago(new Date()),
  ): Promise<DatosVacaciones> {
    const [contratos, datos, solicitudes, feriados] = await Promise.all([
      this.repository.listarContratos(vigenteAl, idContrato),
      this.repository.listarDatos(idContrato),
      this.repository.listarSolicitudes(idContrato),
      this.repository.listarFeriados(),
    ]);
    return this.unir(contratos, datos, solicitudes, feriados, [], idContrato);
  }

  private async unir(
    contratos: readonly ContratoRow[],
    datos: readonly DatosRow[],
    solicitudes: readonly SolicitudRow[],
    feriados: readonly FeriadoRow[],
    sucursales: SucursalVacaciones[],
    idContrato?: number,
  ): Promise<DatosVacaciones> {
    const [areas, efectivos] = await Promise.all([
      this.repository.listarAreas(contratos.map((contrato) => contrato.id_contrato)),
      this.diasEfectivos(solicitudes, idContrato),
    ]);
    const porContrato = new Map(datos.map((fila) => [fila.id_contrato, fila]));
    return {
      personas: contratos.map((contrato) =>
        mapPersona(
          contrato,
          areas.get(contrato.id_contrato),
          porContrato.get(contrato.id_contrato),
        ),
      ),
      solicitudes: solicitudes.map((fila) => mapSolicitud(fila, efectivos.get(fila.id_solicitud))),
      feriados: feriados.map(mapFeriado),
      sucursales,
    };
  }

  private async diasEfectivos(
    solicitudes: readonly SolicitudRow[],
    idContrato?: number,
  ): Promise<Map<number, number>> {
    const aprobadas = solicitudes.filter((solicitud) => solicitud.estado === 'aprobada');
    if (aprobadas.length === 0) return new Map();
    const desde = aprobadas.map((s) => s.desde).sort()[0];
    const hasta = aprobadas
      .map((s) => s.hasta)
      .sort()
      .at(-1)!;
    return sumarDiasEfectivos(await this.repository.listarDiasPorMes(desde, hasta, idContrato));
  }

  revisar(
    idsContrato: number[],
    desde: string,
    hasta: string,
    idSolicitud?: number,
  ): Promise<RevisionServidor[]> {
    return this.repository.revisar(idsContrato, desde, hasta, idSolicitud);
  }

  registrar(registro: RegistroVacaciones): Promise<ResultadoRegistro[]> {
    return this.repository.registrar(registro);
  }

  responder(respuesta: RespuestaSolicitud): Promise<void> {
    return this.repository.responder(respuesta);
  }

  anular(idSolicitud: number, motivo: string): Promise<void> {
    return this.repository.anular(idSolicitud, motivo);
  }

  firmarComprobante(idSolicitud: number, fecha: string): Promise<void> {
    return this.repository.firmarComprobante(idSolicitud, fecha);
  }

  guardarDatos(cambio: CambioDatos): Promise<void> {
    return this.repository.guardarDatos(cambio);
  }

  guardarFeriado(feriado: NuevoFeriado): Promise<void> {
    return this.repository.guardarFeriado(feriado);
  }

  eliminarFeriado(idFeriado: number): Promise<void> {
    return this.repository.eliminarFeriado(idFeriado);
  }
}
