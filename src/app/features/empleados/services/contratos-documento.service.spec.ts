import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ContratosDocumentoRepository } from '../data-access/contratos-documento.repository';
import { contratoEmitidoDePrueba } from '../testing/contrato-documento.fixture';
import { ContratosDocumentoService } from './contratos-documento.service';
import { DocumentosTrabajadorService } from './documentos-trabajador.service';

describe('ContratosDocumentoService', () => {
  const repository = { listar: vi.fn(), firmar: vi.fn() };
  const documentos = { agregar: vi.fn(), eliminar: vi.fn() };
  const guardado = { id: 5, ruta: '1/7/x.pdf' };
  const archivo = new File(['%PDF-1.7'], 'firmado.pdf');
  let servicio: ContratosDocumentoService;

  beforeEach(() => {
    vi.resetAllMocks();
    documentos.agregar.mockResolvedValue(guardado);
    documentos.eliminar.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ContratosDocumentoRepository, useValue: repository },
        { provide: DocumentosTrabajadorService, useValue: documentos },
      ],
    });
    servicio = TestBed.inject(ContratosDocumentoService);
  });

  it('busca el del contrato pedido entre los de la persona', async () => {
    const emitido = contratoEmitidoDePrueba();
    repository.listar.mockResolvedValue([contratoEmitidoDePrueba({ idContrato: 2 }), emitido]);
    expect(await servicio.delContrato(7, 9)).toEqual(emitido);
    expect(await servicio.delContrato(7, 99)).toBeNull();
  });

  it('la copia firmada queda entre los documentos y unida al contrato', async () => {
    await servicio.guardarFirmada(contratoEmitidoDePrueba(), archivo);
    expect(documentos.agregar).toHaveBeenCalledWith(7, {
      archivo,
      tipo: 'contrato',
      detalle: 'Contrato N° 14 firmado',
      venceEl: null,
    });
    expect(repository.firmar).toHaveBeenCalledWith(3, 5);
    expect(documentos.eliminar).not.toHaveBeenCalled();
  });

  it('si no se une al contrato, no deja una copia suelta y conserva el motivo', async () => {
    repository.firmar.mockRejectedValue(new Error('Motivo'));
    documentos.eliminar.mockRejectedValue(new Error('red'));
    await expect(servicio.guardarFirmada(contratoEmitidoDePrueba(), archivo)).rejects.toThrow(
      'Motivo',
    );
    expect(documentos.eliminar).toHaveBeenCalledWith(guardado);
  });
});
