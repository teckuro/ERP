import { TestBed } from '@angular/core/testing';

import { DocumentoLiquidacionService } from '../../../core/services/documento-liquidacion.service';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { PARAMETROS_EJEMPLO_RESPALDO } from '../../../shared/components/documento-liquidacion-sheet/liquidacion-ejemplo.rules';
import { AdminUsuariosClient } from '../data-access/admin-usuarios.client';
import { AdministracionRepository } from '../data-access/administracion.repository';
import { AdministracionService } from './administracion.service';

describe('AdministracionService.obtenerParametrosEjemplo', () => {
  const repository = { obtenerParametrosEjemplo: vi.fn() };

  beforeEach(() => {
    repository.obtenerParametrosEjemplo.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: AdministracionRepository, useValue: repository },
        { provide: AdminUsuariosClient, useValue: {} },
        { provide: EmpresaActivaService, useValue: {} },
        { provide: DocumentoLiquidacionService, useValue: {} },
      ],
    });
  });

  it('entrega los indicadores vigentes', async () => {
    const vigentes = { ...PARAMETROS_EJEMPLO_RESPALDO, periodo: '2027-01', uf: 42_000 };
    repository.obtenerParametrosEjemplo.mockResolvedValue(vigentes);
    expect(await TestBed.inject(AdministracionService).obtenerParametrosEjemplo()).toEqual(
      vigentes,
    );
  });

  it('usa el respaldo si la consulta falla o viene incompleta', async () => {
    const servicio = TestBed.inject(AdministracionService);
    repository.obtenerParametrosEjemplo.mockRejectedValueOnce(new Error('red caída'));
    expect(await servicio.obtenerParametrosEjemplo()).toEqual(PARAMETROS_EJEMPLO_RESPALDO);
    repository.obtenerParametrosEjemplo.mockResolvedValueOnce(null);
    expect(await servicio.obtenerParametrosEjemplo()).toEqual(PARAMETROS_EJEMPLO_RESPALDO);
  });
});
