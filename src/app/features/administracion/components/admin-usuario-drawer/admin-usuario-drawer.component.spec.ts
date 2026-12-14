import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { PerfilAcceso, UsuarioErp } from '../../models/administracion.model';
import { AdminUsuarioDrawerComponent } from './admin-usuario-drawer.component';

const perfil = (idPerfil: number, nombre: string): PerfilAcceso => ({
  idPerfil,
  idEmpresa: 1,
  nombre,
  descripcion: null,
  rolBase: 'consulta_remuneraciones',
  permisos: {},
  activo: true,
  fechaCreacion: '2026-11-03',
});

const USUARIO: UsuarioErp = {
  id: 'u1',
  email: 'persona@empresa.test',
  nombre: 'Persona Ficticia',
  rol: 'consulta_remuneraciones',
  idPerfil: 1,
  desactivado: false,
  debeCambiarPassword: false,
  ultimoAcceso: null,
  creadoEn: null,
};

describe('AdminUsuarioDrawerComponent', () => {
  let fixture: ComponentFixture<AdminUsuarioDrawerComponent>;

  const abrir = (modo: 'crear' | 'editar', usuario: UsuarioErp | null = null) => {
    fixture = TestBed.createComponent(AdminUsuarioDrawerComponent);
    fixture.componentRef.setInput('modo', modo);
    fixture.componentRef.setInput('usuario', usuario);
    fixture.componentRef.setInput('perfiles', [perfil(1, 'Consulta'), perfil(2, 'Operación')]);
    fixture.detectChanges();
  };
  const boton = (texto: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === texto,
    );

  it('bloquea «Crear usuario» mientras guarda', () => {
    abrir('crear');
    const drawer = fixture.componentInstance;
    const emitidos: unknown[] = [];
    drawer.crear.subscribe((v) => emitidos.push(v));
    drawer.email.set('nueva@empresa.test');
    drawer.nombre.set('Persona Nueva');
    drawer.generarPassword();
    fixture.detectChanges();
    expect(boton('Crear usuario')?.disabled).toBe(false);

    fixture.componentRef.setInput('guardando', true);
    fixture.detectChanges();
    expect(boton('Creando…')?.disabled).toBe(true);
    drawer.emitirCrear();
    expect(emitidos).toHaveLength(0);
  });

  it('corregir el nombre emite solo el nombre', () => {
    abrir('editar', USUARIO);
    const drawer = fixture.componentInstance;
    const emitidos: unknown[] = [];
    drawer.guardarCambios.subscribe((v) => emitidos.push(v));
    expect(boton('Guardar cambios')?.disabled).toBe(true);

    drawer.nombre.set('  Persona Corregida ');
    fixture.detectChanges();
    boton('Guardar cambios')?.click();
    expect(emitidos).toEqual([{ userId: 'u1', nombre: 'Persona Corregida' }]);

    drawer.nombre.set('');
    fixture.detectChanges();
    expect(boton('Guardar cambios')?.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Ingrese el nombre completo');
  });

  it('una cuenta sin nombre puede cambiar de perfil sin completarlo', () => {
    abrir('editar', { ...USUARIO, nombre: null });
    fixture.componentInstance.idPerfil.set(2);
    expect(fixture.componentInstance.cambios()).toEqual({ userId: 'u1', idPerfil: 2 });
    expect(fixture.componentInstance.errorNombreEdicion()).toBeNull();
  });

  it('ofrece enviar el enlace de contraseña solo con el acceso vigente', () => {
    abrir('editar', USUARIO);
    expect(boton('Enviar enlace para cambiar la contraseña')).toBeDefined();
    fixture.componentRef.setInput('usuario', { ...USUARIO, desactivado: true });
    fixture.detectChanges();
    expect(boton('Enviar enlace para cambiar la contraseña')).toBeUndefined();
  });
});
