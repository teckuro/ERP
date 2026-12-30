import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AsistentePreguntorError,
  AsistentePreguntorService,
} from '../../../../core/services/asistente-preguntor.service';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { PreguntorContainerComponent } from './preguntor-container.component';

describe('PreguntorContainerComponent', () => {
  let fixture: ComponentFixture<PreguntorContainerComponent>;
  let asistente: { consultar: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    asistente = { consultar: vi.fn().mockResolvedValue('Guía breve') };

    await TestBed.configureTestingModule({
      imports: [PreguntorContainerComponent],
      providers: [
        ShellPageContextService,
        { provide: AsistentePreguntorService, useValue: asistente },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PreguntorContainerComponent);
    fixture.detectChanges();
  });

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const boton = (nombre: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
      b.textContent?.includes(nombre),
    )!;

  it('parte vacía, con Preguntar deshabilitado y el aviso de que responde una IA', () => {
    expect(boton('Preguntar').disabled).toBe(true);
    expect(texto()).toContain('Aquí responde una IA');
    expect(texto()).toContain('La respuesta es orientativa');
  });

  it('no consulta sin texto', async () => {
    fixture.componentInstance.escribir('   ');
    await fixture.componentInstance.enviar();
    expect(asistente.consultar).not.toHaveBeenCalled();
  });

  it('muestra la respuesta tras enviar, identificada como de IA', async () => {
    fixture.componentInstance.escribir(' ¿Qué revisar? ');
    await fixture.componentInstance.enviar();
    fixture.detectChanges();

    expect(asistente.consultar).toHaveBeenCalledWith('¿Qué revisar?');
    expect(fixture.componentInstance.respuesta()).toBe('Guía breve');
    expect(texto()).toContain('Guía breve');
    expect(texto()).toContain('Respuesta generada por IA');
  });

  it('avisa si la pregunta cambió después de responder', async () => {
    fixture.componentInstance.escribir('Una');
    await fixture.componentInstance.enviar();
    fixture.componentInstance.escribir('Otra');
    fixture.detectChanges();
    expect(texto()).toContain('Respuesta de IA a la pregunta anterior');
  });

  it('un segundo envío mientras consulta no repite la consulta', async () => {
    fixture.componentInstance.escribir('Una');
    const primera = fixture.componentInstance.enviar();
    await fixture.componentInstance.enviar();
    await primera;
    expect(asistente.consultar).toHaveBeenCalledTimes(1);
  });

  it('si falla, muestra el mensaje y conserva la pregunta', async () => {
    asistente.consultar.mockRejectedValue(new AsistentePreguntorError('Espere un momento.'));
    fixture.componentInstance.escribir('Una');
    await fixture.componentInstance.enviar();
    fixture.detectChanges();

    expect(texto()).toContain('No se pudo consultar');
    expect(texto()).toContain('Espere un momento.');
    expect(fixture.componentInstance.pregunta()).toBe('Una');
  });

  it('no muestra el detalle de un error inesperado', async () => {
    asistente.consultar.mockRejectedValue(new Error('detalle interno'));
    fixture.componentInstance.escribir('Una');
    await fixture.componentInstance.enviar();
    fixture.detectChanges();
    expect(texto()).not.toContain('detalle interno');
  });

  it('Limpiar mientras consulta descarta la respuesta que llega después', async () => {
    let responder!: (valor: string) => void;
    asistente.consultar.mockReturnValue(new Promise<string>((ok) => (responder = ok)));
    fixture.componentInstance.escribir('Una');
    const envio = fixture.componentInstance.enviar();
    fixture.componentInstance.limpiar();
    responder('Tarde');
    await envio;
    fixture.detectChanges();

    expect(fixture.componentInstance.estado()).toBe('vacia');
    expect(fixture.componentInstance.pregunta()).toBe('');
    expect(texto()).not.toContain('Tarde');
  });
});
