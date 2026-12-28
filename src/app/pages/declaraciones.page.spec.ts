import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { DeclaracionesPage, pestanaDeclaracionesDesdeQuery } from './declaraciones.page';

describe('DeclaracionesPage (H4)', () => {
  it('la pestaña sale de ?pestana= y por defecto es el Libro de remuneraciones', () => {
    expect(pestanaDeclaracionesDesdeQuery('previred')).toBe('previred');
    expect(pestanaDeclaracionesDesdeQuery('lre')).toBe('lre');
    expect(pestanaDeclaracionesDesdeQuery('dj1887')).toBe('dj1887');
    expect(pestanaDeclaracionesDesdeQuery(null)).toBe('lre');
    expect(pestanaDeclaracionesDesdeQuery('otra')).toBe('lre');
  });

  it('cambiar de pestaña conserva los demás parámetros de la URL', () => {
    const params = new BehaviorSubject(
      convertToParamMap({ pestana: 'lre', nominaPeriodoId: 'n-1' }),
    );
    const navigate = vi.fn().mockResolvedValue(true);
    const route = {
      queryParamMap: params.asObservable(),
      snapshot: { queryParamMap: params.value },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: route },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideComponent(DeclaracionesPage, { set: { template: '' } });
    const page = TestBed.createComponent(DeclaracionesPage).componentInstance;

    expect(page.pestana()).toBe('lre');
    page.seleccionar('previred');
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: route,
      queryParams: { pestana: 'previred' },
      queryParamsHandling: 'merge',
    });

    params.next(convertToParamMap({ pestana: 'previred' }));
    expect(page.pestana()).toBe('previred');
    navigate.mockClear();
    page.seleccionar('previred');
    expect(navigate).not.toHaveBeenCalled();
  });
});
