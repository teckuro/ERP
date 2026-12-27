import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { CertificadosService } from '../../services/certificados.service';
import { certificadoFicticio, trabajadorCertificable } from '../../testing/certificados.fixtures';
import { CertificadosContainer } from './certificados-container';

describe('CertificadosContainer', () => {
  let fixture: ComponentFixture<CertificadosContainer>;
  const servicio = {
    listar: vi.fn(),
    trabajadores: vi.fn(),
    saldo: vi.fn(),
    emitir: vi.fn(),
    obtener: vi.fn(),
  };
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => el().textContent ?? '';
  const esperar = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((listo) => setTimeout(listo));
      fixture.detectChanges();
    }
  };

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    servicio.listar.mockResolvedValue([certificadoFicticio()]);
    servicio.trabajadores.mockResolvedValue([trabajadorCertificable()]);
    servicio.obtener.mockResolvedValue(certificadoFicticio());
    servicio.emitir.mockResolvedValue(1);
  });

  async function crear(query: Record<string, string> = {}, soloConsulta = false) {
    TestBed.configureTestingModule({
      imports: [CertificadosContainer],
      providers: [
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: ActivatedRoute, useValue: { queryParams: new BehaviorSubject(query) } },
        { provide: CertificadosService, useValue: servicio },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(CertificadosContainer);
    fixture.detectChanges();
    await esperar();
    return { container: fixture.componentInstance, navegar };
  }

  it('lista los certificados y abre el detalle con su texto', async () => {
    await crear();
    el().querySelector<HTMLButtonElement>('[data-testid="ver-certificado"]')!.click();
    await esperar();
    expect(texto()).toContain('Certificado N° 0001');
    expect(texto()).toContain('certifica que Ana Prueba Rojas');
  });

  it('solo consulta: no ofrece emitir ni abre el panel del enlace', async () => {
    const { container } = await crear({ emitir: '7' }, true);
    expect(texto()).not.toContain('Emitir certificado');
    expect(container.panel()).toBeNull();
    expect(servicio.trabajadores).not.toHaveBeenCalled();
  });

  it('el enlace abre el panel con la persona y se limpia', async () => {
    const { container, navegar } = await crear({ emitir: '7' });
    expect(container.panel()).toEqual({ tipo: 'emitir', idContrato: 10 });
    expect(navegar.mock.calls[0][1]).toMatchObject({ queryParams: { emitir: null } });
  });

  it('avisa si la persona del enlace no puede recibir certificados', async () => {
    const { container } = await crear({ emitir: '999' });
    expect(container.panel()).toEqual({ tipo: 'emitir', idContrato: null });
    expect(texto()).toContain('no tiene un contrato de trabajo ya iniciado');
  });

  it('si la base rechaza, el panel sigue abierto con el motivo', async () => {
    servicio.emitir.mockRejectedValue(new Error('Aún no tiene sueldos pagados.'));
    const { container } = await crear();
    await container.nuevo();
    await container.emitir({ idContrato: 10, tipo: 'renta', destino: '', dias: null });
    await esperar();
    expect(container.panel()?.tipo).toBe('emitir');
    expect(texto()).toContain('Aún no tiene sueldos pagados.');
  });

  it('sin saldo de partida no deja emitir', async () => {
    servicio.saldo.mockResolvedValue({ dias: 40, faltaSaldo: true });
    await crear({ emitir: '7' });
    const tipo = el().querySelector<HTMLSelectElement>('#certificado-tipo')!;
    tipo.value = 'vacaciones';
    tipo.dispatchEvent(new Event('change'));
    await esperar();
    expect(texto()).toContain('Falta su saldo de partida');
    el().querySelector<HTMLButtonElement>('[data-testid="emitir-certificado"]')!.click();
    await esperar();
    expect(servicio.emitir).not.toHaveBeenCalled();
  });

  it('con error de carga permite reintentar', async () => {
    servicio.listar.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const { container } = await crear();
    expect(texto()).toContain('Reintentar');
    await container.cargar();
    expect(container.errorCarga()).toBe('');
    expect(container.filas()).toHaveLength(1);
  });
});
