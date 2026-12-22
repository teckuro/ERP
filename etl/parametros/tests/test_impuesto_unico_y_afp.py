#!/usr/bin/env python3
"""Impuesto único: tabla general (art. 43 N° 1 LIR), no la de autoridades (art. 52 bis). AFP completas."""

from __future__ import annotations

import json
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


@pytest.fixture(scope="module")
def scraper():
    spec = spec_from_file_location("scrape_mensual_v611", ROOT / "03_scrape_parametros_mensuales_v611_json.py")
    assert spec is not None and spec.loader is not None
    module = module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def html_sii(corte: str, rebaja: str) -> str:
    """Tramos de diciembre de 2026 publicados por el SII, abreviados."""
    celdas = [
        "-.-", "$ 982.827,00", "Exento", "-.-", "Exento",
        "$ 982.827,01", "$ 8.736.240,00", "0,304", "$ 1.295.875,60", "20 %",
        "$ 8.736.240,01", f"$ {corte},00", "0,35", "$ 1.697.742,64", "27 %",
        f"$ {corte},01", "Y MÁS", "0,4", f"$ {rebaja}", "MÁS DE 27 %",
    ]
    return "<h3>Diciembre 2026</h3><p>MENSUAL</p>" + "".join(f"<p>{c}</p>" for c in celdas) + "<p>QUINCENAL</p>"


def test_usa_la_pagina_de_la_tabla_general(scraper):
    assert scraper.build_sii_impuesto_url("2026-12").endswith("/impuesto2026.htm")


def test_acepta_la_tabla_general(scraper, monkeypatch):
    monkeypatch.setattr(scraper, "download_text", lambda *a, **k: html_sii("22.568.620", "2.826.173,64"))
    rows = scraper.parse_sii_impuesto_unico("2026-12")["tabla_impuesto_unico"]
    assert (rows[-2]["hasta"], rows[-1]["factor"], rows[-1]["rebaja"]) == (22568620.0, 0.4, 2826173.64)


def test_rechaza_la_tabla_de_autoridades(scraper, monkeypatch):
    monkeypatch.setattr(scraper, "download_text", lambda *a, **k: html_sii("10.920.300", "2.243.757,64"))
    with pytest.raises(ValueError, match="310"):
        scraper.parse_sii_impuesto_unico("2026-12")


def test_rechaza_una_tabla_vacia(scraper):
    with pytest.raises(ValueError, match="incompleta"):
        scraper.validar_tabla_impuesto_general([])


def test_el_seed_y_la_carga_incluyen_las_siete_afp(scraper):
    seed = json.loads((ROOT / "out_v611_seed" / "seed_v611.json").read_text(encoding="utf-8"))
    esperadas = set(scraper.KNOWN_AFP_NAMES)
    assert {a["nombre"] for a in seed["afp"]} == esperadas

    seed["afp"] = [a for a in seed["afp"] if a["nombre"] != "PlanVital"]
    updates = scraper.build_afp_updates(seed, "2026-12-01", 1.79, 90.0)
    assert {u["afp_nombre"] for u in updates} == esperadas
