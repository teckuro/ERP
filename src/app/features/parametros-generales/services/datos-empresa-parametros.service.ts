import { inject, Injectable } from '@angular/core';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { desplazarPeriodo } from '../../../shared/dominio/periodo';
import { EmpresasService } from '../../empresas/services/empresas.service';
import type {
  DatosEmpresaMes,
  EstadoParametrosMes,
  ParametrosMes,
  ParametrosVista,
} from '../models/parametros-vista.model';
import { armarConfirmacion, cambiosEnEmpresa } from '../rules/datos-empresa.rules';
import { ParametrosGeneralesService } from './parametros-generales.service';

/** Parámetros de un mes junto a los datos de la empresa, y la confirmación de estos últimos. */
@Injectable({ providedIn: 'root' })
export class DatosEmpresaParametrosService {
  private readonly parametros = inject(ParametrosGeneralesService);
  private readonly empresas = inject(EmpresasService);
  private readonly empresaActiva = inject(EmpresaActivaService);

  async cargar(periodo: string): Promise<ParametrosVista> {
    const [estado, anterior, ultimaConfig, empresa] = await Promise.all([
      this.cargarEstado(periodo),
      this.cargarMes(desplazarPeriodo(periodo, -1)),
      this.parametros.obtenerUltimaClienteConfigHastaPeriodo(periodo),
      this.cargarEmpresa(),
    ]);
    return { ...estado, anterior, ultimaConfig, empresa };
  }

  /** Solo lo que dice si el mes está listo, sin el mes anterior ni la empresa. */
  async cargarEstado(periodo: string): Promise<EstadoParametrosMes> {
    const [actual, periodoRemuneracion] = await Promise.all([
      this.cargarMes(periodo),
      this.parametros.obtenerPeriodoRemuneracion(periodo),
    ]);
    return { actual, periodoRemuneracion };
  }

  private async cargarMes(periodo: string): Promise<ParametrosMes> {
    const [oficiales, catalogos, config] = await Promise.all([
      this.parametros.listar({ periodo }),
      this.parametros.listarCatalogos(periodo),
      this.parametros.obtenerClienteConfig(periodo),
    ]);
    const oficial = oficiales.find((fila) => fila.periodo === periodo) ?? null;
    return { periodo, oficial, catalogos, config };
  }

  private async cargarEmpresa() {
    const activa = await this.empresaActiva.asegurarCargada();
    return activa ? this.empresas.obtenerPorId(activa.idEmpresa) : null;
  }

  /**
   * La mutual, su tasa y las ausencias se guardan en la empresa, que es de donde las lee el
   * cálculo. Va primero: si falla, el mes no queda confirmado con datos que no rigen.
   */
  async confirmar(
    vista: ParametrosVista,
    datos: DatosEmpresaMes,
    puedeEditarEmpresa: boolean,
  ): Promise<void> {
    const { oficial } = vista.actual;
    if (!oficial) throw new Error('Este mes todavía no tiene datos oficiales.');
    const cambios = cambiosEnEmpresa(vista.empresa, datos);
    if (vista.empresa && cambios && puedeEditarEmpresa) {
      await this.empresas.cambiarReglasCalculo(vista.empresa.idEmpresa, cambios);
    }
    await this.parametros.guardarClienteConfig(armarConfirmacion(oficial, datos, new Date()));
  }
}
