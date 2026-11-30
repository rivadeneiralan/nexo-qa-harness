def test_busqueda_por_nombre():
    productos = ["Mate", "Termo", "Bombilla"]
    coincidencias = [p for p in productos if "mat" in p.casefold()]
    assert coincidencias == ["Mate"]
