"""Modo demonstração: só o gestor liga, os motoboys andam e nada vai para o banco."""

import time

from radar_tracker import simulacao
from tests.conftest import criar_usuario, entrar


def test_gestor_liga_e_desliga_a_simulacao(client, app, monkeypatch):
    monkeypatch.setattr(simulacao, "INTERVALO_S", 1)
    assert client.post("/api/simulacao", json={"acao": "iniciar", "minutos": 1}).get_json()["ativa"] is True
    frota = app.extensions["radar"]["frota"]
    time.sleep(7)  # o primeiro sai depois de 5 s
    estado = frota.snapshot()
    assert any(m["status"] == "EM_ROTA" for m in estado.values())
    assert client.post("/api/simulacao", json={"acao": "parar"}).get_json()["ativa"] is False
    assert all(m["status"] == "LIVRE" and not m["rota"] for m in frota.snapshot().values())
    banco = app.extensions["radar"]["banco"]
    with banco.conexao() as conn:
        assert conn.execute("SELECT COUNT(*) FROM historico").fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM tracklog").fetchone()[0] == 0


def test_operador_nao_ve_a_simulacao(app):
    cliente = app.test_client()
    entrar(cliente, criar_usuario(app, "op", perfil="operador"))
    assert cliente.get("/api/simulacao").status_code == 403


def test_duracao_invalida(client):
    assert client.post("/api/simulacao", json={"acao": "iniciar", "minutos": 999}).status_code == 400


def test_perfil_acelera_na_reta_e_freia_na_curva():
    import random
    # reta longa para leste e depois curva de 90° para o norte
    pontos = [(-26.5, -49.10 + i * 0.001) for i in range(8)] + [(-26.5 + 0.001, -49.093)]
    cruzeiro, limite = simulacao.perfil_velocidade(pontos, random.Random(1))
    assert cruzeiro[0] * 3.6 > 50          # reta de ~700 m
    assert limite[7] * 3.6 < 23            # curva de 90°
    assert limite[0] == limite[-1] == 0    # sai e chega parado
