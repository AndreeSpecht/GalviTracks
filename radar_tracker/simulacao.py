"""Modo demonstração: motoboys virtuais fazendo entregas pelas ruas, sem celular.

Cada motoboy livre recebe de 2 a 4 clientes cadastrados, sai da loja, segue o
traçado do OSRM (ruas de verdade), acelera nas retas, freia nas curvas, para
em alguns semáforos, fica alguns minutos em cada cliente e volta para a loja.
Depois de uma pausa, começa outra entrega, até acabar o tempo da demonstração.

As posições entram pelo mesmo caminho do OwnTracks (filtro de GPS, alertas,
SSE), mas NÃO são gravadas no banco: nem na trilha nem no histórico. Assim a
demonstração não suja os dados reais da loja.
"""

import logging
import math
import random
import threading
import time

from . import geo
from .frota import EM_ROTA, LIVRE
from .roteamento import calcular_rota

log = logging.getLogger(__name__)

INTERVALO_S = 2          # de quanto em quanto tempo o "celular" manda a posição
ACELERACAO = 1.6         # m/s² ao sair de um semáforo ou de uma curva
FRENAGEM = 2.2           # m/s² ao chegar numa curva ou parada
CONTATO_RECENTE_S = 300  # motoboy com celular de verdade ativo não entra na simulação

# Clientes de reserva, caso o cadastro tenha poucos (bairros de Jaraguá do Sul)
RESERVA = [
    ("Oficina Centro", -26.4851, -49.0713), ("Auto Center Vila Nova", -26.4935, -49.0889),
    ("Funilaria Czerniewicz", -26.4702, -49.0937), ("Mecânica Barra do Rio Cerro", -26.4562, -49.1238),
    ("Retífica Jaraguá Esquerdo", -26.4903, -49.0980), ("Oficina Três Rios do Sul", -26.5155, -49.1152),
    ("Auto Elétrica Amizade", -26.4659, -49.0764), ("Moto Peças Nereu Ramos", -26.5012, -49.0585),
]


class Simulacao:
    def __init__(self, frota, banco, config):
        self.frota, self.banco, self.config = frota, banco, config
        self._parar = threading.Event()
        self._threads = []
        self._lock = threading.Lock()
        self.fim_ts = 0
        self.motos = []

    # --- Controle (chamado pela API) ---
    def ativa(self):
        return any(t.is_alive() for t in self._threads)

    def status(self):
        ativa = self.ativa()
        return {"ativa": ativa, "fim_ts": self.fim_ts if ativa else 0,
                "restante_s": max(0, int(self.fim_ts - time.time())) if ativa else 0,
                "motoboys": [self.frota.motoboys[m]["nome"] for m in self.motos] if ativa else []}

    def iniciar(self, minutos=120):
        with self._lock:
            if self.ativa():
                return False
            agora = time.time()
            snap = self.frota.snapshot()
            # Só usa quem está livre, sem rota montada e sem celular de verdade mandando posição
            self.motos = [int(mid) for mid, m in snap.items()
                          if m["status"] == LIVRE and not m["rota"]
                          and agora - (m.get("recebido_em") or 0) > CONTATO_RECENTE_S]
            if not self.motos:
                return False
            self._parar.clear()
            self.fim_ts = int(agora + minutos * 60)
            self._threads = [threading.Thread(target=self._motoboy, args=(mid, i), daemon=True,
                                              name=f"simulacao-{mid}") for i, mid in enumerate(self.motos)]
            for t in self._threads:
                t.start()
            log.info("Simulação iniciada por %d min com %d motoboys.", minutos, len(self.motos))
            return True

    def parar(self):
        self._parar.set()
        for t in self._threads:
            t.join(timeout=5)
        log.info("Simulação encerrada.")
        return True

    # --- Um motoboy virtual ---
    def _esperar(self, segundos):
        """Dorme até `segundos` ou até o fim da demonstração. True = deve encerrar."""
        restante = self.fim_ts - time.time()
        return self._parar.wait(max(0, min(segundos, restante))) or time.time() >= self.fim_ts

    def _motoboy(self, mid, ordem):
        rnd = random.Random(time.time_ns() + mid)
        bateria = rnd.uniform(72, 98)
        try:
            # Saídas escalonadas: na abertura eles não ficam todos um em cima do outro
            if self._esperar(5 + ordem * rnd.uniform(25, 45)):
                return
            while True:
                paradas = self._sortear_paradas(rnd)
                for nome, lat, lon in paradas:
                    self.frota.adicionar_parada(mid, nome, lat, lon)
                self.frota.otimizar(mid)
                self.frota.iniciar(mid, str(rnd.randint(41000, 49999)))
                rota = self.frota.snapshot()[str(mid)]["rota"]
                calc = calcular_rota(rota, self.frota.base, self.config)
                pontos = calc["pontos"] or [(self.frota.base["lat"], self.frota.base["lon"]),
                                            *[(p["lat"], p["lon"]) for p in rota],
                                            (self.frota.base["lat"], self.frota.base["lon"])]
                encerrar, bateria = self._percorrer(mid, pontos, rota, rnd, bateria)
                self.frota.finalizar(mid)  # sem registrar: não vai para o histórico
                if encerrar:
                    return
                # Pausa na loja separando a próxima entrega
                if self._parado(mid, self.frota.base["lat"], self.frota.base["lon"], rnd.uniform(90, 300), rnd, bateria):
                    return
        except Exception:
            log.exception("Simulação do motoboy %s falhou.", mid)
        finally:
            self.frota.finalizar(mid)

    def _sortear_paradas(self, rnd):
        base = self.frota.base
        clientes = [(c["nome"], c["lat"], c["lon"]) for c in self.banco.listar_clientes()
                    if c.get("lat") is not None and c.get("lon") is not None
                    and 0.5 < geo.haversine(base["lat"], base["lon"], c["lat"], c["lon"]) < 12]
        if len(clientes) < 4:
            clientes += RESERVA
        return rnd.sample(clientes, rnd.randint(2, min(4, len(clientes))))

    def _enviar(self, mid, lat, lon, vel_kmh, curso, rnd, bateria):
        """Mesma entrada do OwnTracks: contato + filtro de GPS (sem gravar a trilha)."""
        self.frota.registrar_contato(mid, bateria=int(bateria), carregando=False)
        self.frota.atualizar_posicao(mid, lat, lon, int(time.time()), precisao_m=rnd.randint(4, 14),
                                     vel_dispositivo=round(vel_kmh), curso=curso)

    def _parado(self, mid, lat, lon, segundos, rnd, bateria):
        """Fica parado (cliente, loja) mandando posição com o tremido normal do GPS."""
        fim = time.time() + segundos
        while time.time() < fim:
            j_lat, j_lon = rnd.gauss(0, 0.00002), rnd.gauss(0, 0.00002)  # ~2 m
            self._enviar(mid, lat + j_lat, lon + j_lon, 0, None, rnd, bateria)
            if self._esperar(INTERVALO_S * 3):
                return True
        return False

    def _percorrer(self, mid, pontos, rota, rnd, bateria):
        cruzeiro, limite_curva = perfil_velocidade(pontos, rnd)
        for k in indices_das_paradas(pontos, rota):
            limite_curva[k] = 0.0
        indices_parada = indices_das_paradas(pontos, rota)
        gasto_bateria = rnd.uniform(0.003, 0.006)  # % por segundo
        dist_acum = [0.0]
        for a, b in zip(pontos, pontos[1:]):
            dist_acum.append(dist_acum[-1] + geo.haversine(*a, *b) * 1000)
        ultimo = len(pontos) - 1
        pos_m, vel, i, proxima_parada = 0.0, 0.0, 0, 0
        while i < ultimo:
            semaforo = False
            # Física em passos de 1 s; o "celular" manda a posição a cada INTERVALO_S
            for _ in range(INTERVALO_S):
                desejada = cruzeiro[i]
                for k in range(i + 1, len(pontos)):   # olha 150 m à frente para frear a tempo
                    d = dist_acum[k] - pos_m
                    if d > 150:
                        break
                    desejada = min(desejada, math.sqrt(limite_curva[k] ** 2 + 2 * FRENAGEM * max(d, 0)))
                desejada *= rnd.uniform(0.95, 1.03)  # mão no acelerador não é constante
                vel = min(vel + ACELERACAO, desejada) if vel < desejada else max(vel - FRENAGEM, desejada)
                pos_m += max(vel, 1.0)
                while i < ultimo and pos_m >= dist_acum[i + 1]:
                    i += 1
                    if i < ultimo and limite_curva[i] < 7 and rnd.random() < 0.12:
                        semaforo = True   # cruzamento: às vezes pega o sinal vermelho
                if i >= ultimo:
                    break
            if i >= ultimo:
                lat, lon, curso = *pontos[-1], None
            else:
                frac = (pos_m - dist_acum[i]) / max(dist_acum[i + 1] - dist_acum[i], 0.01)
                (la, oa), (lb, ob) = pontos[i], pontos[i + 1]
                lat, lon, curso = la + (lb - la) * frac, oa + (ob - oa) * frac, geo.rumo(la, oa, lb, ob)
            bateria = max(15, bateria - gasto_bateria * INTERVALO_S)
            # Velocímetro com a variação normal de quem pilota (nunca cravado)
            vel_kmh = max(0.0, vel * 3.6 + rnd.gauss(0, 1.8)) if vel > 3 else vel * 3.6
            self._enviar(mid, lat, lon, vel_kmh, curso, rnd, bateria)
            if self._esperar(INTERVALO_S):
                return True, bateria
            if proxima_parada < len(indices_parada) and i >= indices_parada[proxima_parada]:
                # Chegou no cliente: de 1,5 a 4 minutos entregando
                p = rota[proxima_parada]
                proxima_parada += 1
                vel = 0.0
                if self._parado(mid, p["lat"], p["lon"], rnd.uniform(90, 240), rnd, bateria):
                    return True, bateria
            elif semaforo:
                vel = 0.0
                if self._parado(mid, lat, lon, rnd.uniform(15, 40), rnd, bateria):
                    return True, bateria
        return False, bateria


def perfil_velocidade(pontos, rnd):
    """Velocidades em m/s: limite em cada curva e cruzeiro de cada trecho (rápido nas retas longas)."""
    n = len(pontos)
    cruzeiro, limite, curvas = [0.0] * n, [99.0] * n, [0.0] * n
    limite[0] = limite[-1] = 0.0
    for k in range(1, n - 1):
        r1 = geo.rumo(*pontos[k - 1], *pontos[k])
        r2 = geo.rumo(*pontos[k], *pontos[k + 1])
        curvas[k] = abs((r2 - r1 + 180) % 360 - 180)
        if curvas[k] > 100:
            limite[k] = rnd.uniform(10, 14) / 3.6
        elif curvas[k] > 50:
            limite[k] = rnd.uniform(16, 22) / 3.6
        elif curvas[k] > 20:
            limite[k] = rnd.uniform(26, 34) / 3.6
    # Agrupa os trechos em "ruas retas" (até a próxima curva de mais de 20°)
    k = 0
    while k < n - 1:
        fim = k + 1
        while fim < n - 1 and curvas[fim] <= 20:
            fim += 1
        reta_m = sum(geo.haversine(*pontos[j], *pontos[j + 1]) for j in range(k, fim)) * 1000
        kmh = rnd.uniform(52, 64) if reta_m > 400 else rnd.uniform(42, 52) if reta_m > 150 else rnd.uniform(30, 40)
        for j in range(k, fim):
            cruzeiro[j] = kmh / 3.6
        k = fim
    return cruzeiro, limite


def indices_das_paradas(pontos, rota):
    """Ponto do traçado mais próximo de cada cliente, na ordem da rota."""
    indices, inicio = [], 0
    for p in rota:
        melhor = min(range(inicio, len(pontos)),
                     key=lambda k: geo.haversine(pontos[k][0], pontos[k][1], p["lat"], p["lon"]),
                     default=len(pontos) - 1)
        indices.append(melhor)
        inicio = melhor
    return indices
