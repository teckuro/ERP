import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CrearUsuarioInput } from '../../models/administracion.model';
import { presentarUsuarios } from '../../presenters/administracion-vista.presenter';
import { perfilFicticio, usuarioFicticio } from '../../testing/administracion.fixtures';
import { PanelUsuarioComponent } from './panel-usuario.component';

const PERFILES = [
  perfilFicticio(),
  perfilFicticio({ idPerfil: 2, nombre: 'Antiguo', activo: false }),
];
const vista = (cambios: Parameters<typeof usuarioFicticio>[0] = {}, propio = false) =>
  presentarUsuarios(
    [usuarioFicticio(cambios)],
    PERFILES,
    propio ? 'u1' : null,
    new Date(2026, 11, 24),
  )[0];

describe('PanelUsuarioComponent', () => {
  let fixture: ComponentFixture<PanelUsuarioComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const boton = (id: string) => el().querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);

  beforeEach(async () => {
    fixture = TestBed.createComponent(PanelUsuarioComponent);
    fixture.componentRef.setInput('perfiles', PERFILES);
    fixture.componentRef.setInput('usuarios', [vista()]);
    await fixture.whenStable();
  });

  it('al crear exige los datos y no repite un correo', () => {
    const crear = vi.fn();
    const panel = fixture.componentInstance;
    panel.crear.subscribe(crear);
    panel.enviar();
    expect(Object.keys(panel.errores()).sort()).toEqual(['email', 'idPerfil', 'nombre']);

    panel.cambiar({ nombre: ' Persona Dos ', email: 'PERSONA.UNO@empresa.test', idPerfil: 1 });
    panel.enviar();
    expect(panel.errores()).toEqual({ email: 'Ya hay un usuario con ese correo.' });
    expect(crear).not.toHaveBeenCalled();

    panel.cambiar({ email: 'Persona.Dos@empresa.test' });
    panel.enviar();
    expect(crear).toHaveBeenCalledWith({
      nombre: 'Persona Dos',
      email: 'persona.dos@empresa.test',
      idPerfil: 1,
      password: panel.formulario().password,
    } satisfies CrearUsuarioInput);
  });

  it('no ofrece perfiles desactivados al crear', () => {
    expect(fixture.componentInstance.opcionesPerfil().map(({ idPerfil }) => idPerfil)).toEqual([1]);
  });

  it('muestra la contraseña temporal solo al recién creado', async () => {
    fixture.componentRef.setInput('creado', {
      nombre: 'Persona Dos',
      email: 'persona.dos@empresa.test',
      idPerfil: 1,
      password: 'Temporal-123',
    });
    await fixture.whenStable();
    expect(boton('clave-temporal')?.textContent).toBe('Temporal-123');
    expect(boton('guardar-usuario')).toBeNull();
  });

  it('en el propio usuario no permite cambiar el perfil ni quitarse el acceso', async () => {
    fixture.componentRef.setInput('usuario', vista({}, true));
    await fixture.whenStable();
    expect(el().querySelector<HTMLSelectElement>('#usuario-perfil')!.disabled).toBe(true);
    expect(boton('quitar-acceso')).toBeNull();
    expect(boton('guardar-usuario')).not.toBeNull();
  });

  it('quitar el acceso pide confirmación', async () => {
    const cambiar = vi.fn();
    fixture.componentInstance.cambiarAcceso.subscribe(cambiar);
    fixture.componentRef.setInput('usuario', vista());
    await fixture.whenStable();
    boton('quitar-acceso')!.click();
    await fixture.whenStable();
    expect(cambiar).not.toHaveBeenCalled();
    fixture.componentInstance.quitarAcceso();
    expect(cambiar).toHaveBeenCalledWith(false);
  });

  it('a quien no tiene acceso solo se le puede devolver', async () => {
    const cambiar = vi.fn();
    fixture.componentInstance.cambiarAcceso.subscribe(cambiar);
    fixture.componentRef.setInput('usuario', vista({ desactivado: true }));
    await fixture.whenStable();
    expect(el().querySelector('form')).toBeNull();
    boton('devolver-acceso')!.click();
    expect(cambiar).toHaveBeenCalledWith(true);
  });

  it('guarda solo lo que cambió y cierra si no cambió nada', async () => {
    const [guardar, cerrar] = [vi.fn(), vi.fn()];
    const panel = fixture.componentInstance;
    panel.guardar.subscribe(guardar);
    panel.cerrar.subscribe(cerrar);
    fixture.componentRef.setInput('usuario', vista());
    await fixture.whenStable();
    panel.enviar();
    expect(cerrar).toHaveBeenCalledOnce();
    panel.cambiar({ nombre: 'Al' });
    panel.enviar();
    expect(panel.errores().nombre).toBeTruthy();
    panel.cambiar({ nombre: 'Persona Corregida' });
    panel.enviar();
    expect(guardar).toHaveBeenCalledExactlyOnceWith({ userId: 'u1', nombre: 'Persona Corregida' });
  });
});
