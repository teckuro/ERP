import { Injectable, inject } from '@angular/core';

import { PlantillasContratoRepository } from '../data-access/plantillas-contrato.repository';
import type {
  Clausula,
  PlantillaContrato,
  PlantillasEmpresa,
} from '../models/plantilla-contrato.model';

@Injectable({ providedIn: 'root' })
export class PlantillasContratoService {
  private readonly repository = inject(PlantillasContratoRepository);

  listar(): Promise<PlantillasEmpresa> {
    return this.repository.listar();
  }

  /** La versión que se leyó va de vuelta: la base rechaza si otra persona la cambió. */
  guardar({ tipo, version }: PlantillaContrato, clausulas: readonly Clausula[]): Promise<void> {
    return this.repository.guardar(tipo, version, clausulas);
  }

  marcarRevisada({ tipo, version }: PlantillaContrato, revisor: string): Promise<void> {
    return this.repository.revisar(tipo, version, revisor.trim());
  }

  exigirRevision(exigir: boolean): Promise<void> {
    return this.repository.exigirRevision(exigir);
  }
}
