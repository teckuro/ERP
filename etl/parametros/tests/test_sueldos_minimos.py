#!/usr/bin/env python3
"""Los sueldos mínimos no se cruzan: el tope de gratificación (art. 50) usa el de 18 a 65 años."""

from __future__ import annotations

import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from v611_parametros_generales_schema import validate_sueldos_minimos  # noqa: E402

# Texto abreviado con las filas que lee el parser. Sueldos mínimos de julio de 2026 (Previred);
# la asignación familiar es solo de relleno, para que el parser llegue al final.
TEXTO_PDF = """
Al 31 de Julio del 2026: $40.844,79 $71.649 $859.788
Al 30 de Junio del 2026: $40.820,31
Para afiliados a una AFP (90 UF): $3.676.031 Trab. Dependientes e Independientes: $553.553
Para afiliados al INP (60 UF): $2.450.687 Menores de 18 y Mayores de 65: $412.938
Para Seguro de Cesantía (135,2 UF): $5.522.216 Trabajadores de Casa Particular: $553.553
Para fines no remuneracionales: $356.815
1 (A) $22.007 Renta < ó = $631.976
2 (B) $13.505 Renta > $631.976 < = $923.067
3 (C) $4.267 Renta > $923.067 < = $1.439.668
4 (D) - Renta > $1.439.668
"""


@pytest.fixture(scope="module")
def scraper():
    spec = spec_from_file_location("scrape_mensual_v611", ROOT / "03_scrape_parametros_mensuales_v611_json.py")
    assert spec is not None and spec.loader is not None
    module = module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def test_cada_monto_del_pdf_queda_en_su_tramo(scraper, monkeypatch):
    monkeypatch.setattr(scraper, "download_bytes", lambda *a, **k: b"%PDF-")
    monkeypatch.setattr(scraper, "extract_pdf_text", lambda _pdf: TEXTO_PDF)

    datos = scraper.parse_previred_indicadores("2026-07", url="https://ejemplo.test/previred.pdf")
    compat = scraper.build_parametros_generales_compat("2026-07", datos)

    assert compat["sueldo_minimo"] == 553553
    assert compat["sueldo_minimo18_65"] == 553553
    assert compat["sueldo_minimo_menor18_mayor65"] == 412938
    assert compat["sueldo_minimo_casa_particular"] == 553553
    assert validate_sueldos_minimos(compat) == []


@pytest.mark.parametrize(
    ("de_18_a_65", "otros"),
    [(412938, 553553), (412938, None), (553553, 600000)],
)
def test_montos_cruzados_detienen_la_carga(de_18_a_65, otros):
    compat = {
        "sueldo_minimo": 553553,
        "sueldo_minimo18_65": de_18_a_65,
        "sueldo_minimo_menor18_mayor65": otros,
    }
    assert validate_sueldos_minimos(compat) != []
