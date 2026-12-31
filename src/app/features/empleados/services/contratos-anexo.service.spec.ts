import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ContratosAnexoRepository } from '../data-access/contratos-anexo.repository';
import { anexoEmitidoDePrueba } from '../testing/contrato-anexo.fixture';
import { ContratosAnexoService } from './contratos-anexo.service';
import { DocumentosTrabajadorService } from './documentos-trabajador.service';

describe('ContratosAnexoService', () => {
  const repository = { listar: vi.fn(), firmar: vi.fn() };
  const documentos = { agregar: vi.fn(), eliminar: vi.fn() };
  const guardado = { id: 5, ruta: '1/7/x.pdf' };
  const archivo = new File(['%PDF-1.7'], 'firmado.pdf');
  let servicio: ContratosAnexoService;

  beforeEach(() => {
    vi.resetAllMocks();
    documentos.agregar.mockResolvedValue(guardado);
    documentos.eliminar.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ContratosAnexoRepository, useValue: repository },
        { provide: DocumentosTrabajadorService, useValue: documentos },
      ],
    });
    servicio = TestBed.inject(ContratosAnexoService);
  });

  it('busca el pedido entre los de esa persona y ese contrato', async () => {
    const anexo = anexoEmitidoDePrueba();
    repository.listar.mockResolvedValue([anexoEmitidoDePrueba({ id: 4 }), anexo]);
    expect(await servicio.buscar(7, 9, 5)).toEqual(anexo);
    await expect(servicio.buscar(7, 2, 5)).rejects.toThrow('No se encontró el anexo');
    await expect(servicio.buscar(7, 9, 99)).rejects.toThrow('No se encontró el anexo');
  });

  it('la copia firmada queda entre los documentos y unida al anexo', async () => {
    await servicio.guardarFirmada(anexoEmitidoDePrueba(), archivo);
    expect(documentos.agregar).toHaveBeenCalledWith(7, {
      archivo,
      tipo: 'anexo',
      detalle: 'Anexo N° 2 firmado',
      venceEl: null,
    });
    expect(repository.firmar).toHaveBeenCalledWith(5, 5);
    expect(documentos.eliminar).not.toHaveBeenCalled();
  });

  it('si no se une al anexo, no deja una copia suelta y conserva el motivo', async () => {
    repository.firmar.mockRejectedValue(new Error('Motivo'));
    documentos.eliminar.mockRejectedValue(new Error('red'));
    await expect(servicio.guardarFirmada(anexoEmitidoDePrueba(), archivo)).rejects.toThrow(
      'Motivo',
    );
    expect(documentos.eliminar).toHaveBeenCalledWith(guardado);
  });
});
