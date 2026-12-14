import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  AdminPerfilDrawerComponent,
  type PerfilEditorState,
} from './admin-perfil-drawer.component';

const PERFIL: PerfilEditorState = {
  idPerfil: 7,
  nombre: 'Operador de prueba',
  descripcion: 'Perfil ficticio',
  rolBase: 'operador_remuneraciones',
  permisos: {},
  activo: true,
  fechaCreacion: '2026-11-03',
};

describe('AdminPerfilDrawerComponent', () => {
  let fixture: ComponentFixture<AdminPerfilDrawerComponent>;

  const crear = (editor: PerfilEditorState) => {
    fixture = TestBed.createComponent(AdminPerfilDrawerComponent);
    fixture.componentRef.setInput('editor', editor);
    fixture.componentRef.setInput(
      'permisoEfectivoFn',
      (modulo: string, tipo: 'ver' | 'editar') => modulo === 'nominas' && tipo === 'ver',
    );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const boton = (el: HTMLElement, texto: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto);

  it('abre un perfil existente en modo lectura, sin campos editables', () => {
    const el = crear(PERFIL);

    expect(el.querySelectorAll('input, select')).toHaveLength(0);
    expect(boton(el, 'Guardar perfil')).toBeUndefined();
    expect(el.textContent).toContain('Operador de prueba');
    expect(el.textContent).toContain('03-11-2026');
    const fila = [...el.querySelectorAll('tbody tr')].find((tr) =>
      tr.textContent?.includes('Nóminas'),
    );
    expect([...(fila?.querySelectorAll('td') ?? [])].map((td) => td.textContent?.trim())).toEqual([
      'Sí',
      'No',
    ]);
  });

  it('«Editar» muestra el formulario y el botón de guardar', () => {
    const el = crear(PERFIL);
    boton(el, 'Editar')?.click();
    fixture.detectChanges();

    expect(el.querySelector('input[name="nombre"]')).not.toBeNull();
    expect(boton(el, 'Guardar perfil')).toBeDefined();
    expect(boton(el, 'Editar')).toBeUndefined();
  });

  it('no ofrece «Editar» en los módulos que solo se consultan', () => {
    const el = crear(PERFIL);
    boton(el, 'Editar')?.click();
    fixture.detectChanges();

    for (const modulo of ['Reportes', 'Asistente', 'Administración']) {
      expect(el.querySelector(`input[aria-label^="Editar ${modulo}"]`)).toBeNull();
    }
    expect(el.querySelector('input[aria-label="Editar Nóminas"]')).not.toBeNull();
  });

  it('un perfil nuevo abre directo en el formulario', () => {
    const el = crear({ ...PERFIL, idPerfil: null, nombre: '', descripcion: '' });

    expect(el.querySelector('input[name="nombre"]')).not.toBeNull();
    expect(el.textContent).toContain('Nuevo perfil de acceso');
  });
});
