import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresasRepository } from '../data-access/empresas.repository';
import type { EmpresaDetalle } from '../models/empresa.model';
import { EmpresasService } from './empresas.service';

const EMPRESA = {
  idEmpresa: 7,
  rut: '76000000',
  dv: '0',
  razonSocial: 'Empresa Prueba SpA',
  giro: 'Comercio',
  representanteLegalNombre: 'Rosa Prueba',
  representanteLegalRut: '11111111',
  representanteLegalDv: '1',
  direccionLinea1: 'Los Aromos 100',
  comuna: null,
  region: null,
  emailContacto: 'contacto@ejemplo.test',
  telefonoContacto: '+56 9 1234 5678',
  estado: 'ACTIVO',
} as unknown as EmpresaDetalle;

describe('EmpresasService.cambiarComuna', () => {
  function crear(empresa: EmpresaDetalle | null) {
    const repository = {
      obtenerPorId: vi.fn().mockResolvedValue(empresa),
      actualizar: vi.fn().mockResolvedValue(empresa),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: EmpresasRepository, useValue: repository }],
    });
    return { service: TestBed.inject(EmpresasService), repository };
  }

  it('cambia la comuna y su región, y conserva el resto de los datos', async () => {
    const { service, repository } = crear(EMPRESA);
    await service.cambiarComuna(7, 'Curicó');
    expect(repository.actualizar).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        comuna: 'Curicó',
        region: 'Maule',
        rut: '76000000',
        dv: '0',
        representanteLegalRut: '11111111',
        direccionLinea1: 'Los Aromos 100',
      }),
    );
  });

  it('si la empresa no se encuentra, no guarda nada', async () => {
    const { service, repository } = crear(null);
    await expect(service.cambiarComuna(7, 'Curicó')).rejects.toThrow('No se encontró la empresa.');
    expect(repository.actualizar).not.toHaveBeenCalled();
  });
});
