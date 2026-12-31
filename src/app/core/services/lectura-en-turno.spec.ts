import { LecturaEnTurno } from './lectura-en-turno';

describe('LecturaEnTurno', () => {
  const lectura = () => {
    let terminar!: () => void;
    let fallar!: (error: Error) => void;
    const promesa = new Promise<void>((listo, mal) => {
      terminar = listo;
      fallar = mal;
    });
    return { leer: vi.fn(() => promesa), terminar, fallar };
  };

  it('lee de inmediato si no hay otra en curso', async () => {
    const turno = new LecturaEnTurno();
    const una = lectura();
    const fin = turno.pedir(una.leer);
    expect(una.leer).toHaveBeenCalledOnce();
    una.terminar();
    await fin;
  });

  it('con varias seguidas lee la primera y la última, nunca dos a la vez', async () => {
    const turno = new LecturaEnTurno();
    const [primera, segunda, tercera] = [lectura(), lectura(), lectura()];
    void turno.pedir(primera.leer);
    void turno.pedir(segunda.leer);
    const fin = turno.pedir(tercera.leer);
    expect(tercera.leer).not.toHaveBeenCalled();

    primera.terminar();
    tercera.terminar();
    await fin;

    expect(segunda.leer).not.toHaveBeenCalled();
    expect(tercera.leer).toHaveBeenCalledOnce();
  });

  it('después de una lectura que falla se puede volver a leer', async () => {
    const turno = new LecturaEnTurno();
    const mala = lectura();
    const fin = turno.pedir(mala.leer);
    mala.fallar(new Error('Failed to fetch'));
    await expect(fin).rejects.toThrow();

    const buena = lectura();
    buena.terminar();
    await turno.pedir(buena.leer);
    expect(buena.leer).toHaveBeenCalledOnce();
  });

  it('al salir de la pantalla no lee lo que estaba en espera', async () => {
    const turno = new LecturaEnTurno();
    const [primera, segunda] = [lectura(), lectura()];
    const fin = turno.pedir(primera.leer);
    void turno.pedir(segunda.leer);
    turno.ngOnDestroy();
    primera.terminar();
    await fin;
    expect(segunda.leer).not.toHaveBeenCalled();
  });
});
