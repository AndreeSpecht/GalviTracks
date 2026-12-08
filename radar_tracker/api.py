"""Rotas HTTP: interface web, API REST do painel e endpoint do OwnTracks."""

import hmac
import io
import ipaddress
import logging
import math
import time
from datetime import datetime, timedelta

from flask import Blueprint, Response, abort, current_app, g, jsonify, render_template, request, send_file
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from . import alertas, geo, roteamento
from .frota import MotoboyNaoEncontrado
from .stream import eventos

log = logging.getLogger(__name__)
# Blueprint: "pacote de rotas" do Flask, registrado no app pelo create_app() (__init__.py)
bp = Blueprint("radar", __name__)


# Atalhos para os serviços guardados no app: estado dos motoboys, SQLite e variáveis do .env
def _frota():
    return current_app.extensions["radar"]["frota"]


def _banco():
    return current_app.extensions["radar"]["banco"]


def _cfg():
    return current_app.extensions["radar"]["config"]


# Exige corpo JSON no formato objeto; senão responde 400
def _json():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(400, description="Corpo JSON inválido.")
    return dados


# Validação do backend: converte o campo pelo tipo, recusa vazio, NaN e lat/lon fora da faixa (400)
def _campo(dados, nome, tipo=str):
    try:
        valor = tipo(dados[nome])
    except (KeyError, TypeError, ValueError):
        abort(400, description=f"Campo '{nome}' ausente ou inválido.")
    if tipo is str:
        valor = valor.strip()
        if not valor:
            abort(400, description=f"Campo '{nome}' não pode ser vazio.")
    if tipo is float and (not math.isfinite(valor) or (nome == "lat" and not -90 <= valor <= 90)
                          or (nome == "lon" and not -180 <= valor <= 180)):
        abort(400, description=f"Campo '{nome}' fora da faixa válida.")
    return valor


# Erros viram JSON {"ok": 0, "erro": ...} para o painel mostrar a mensagem
@bp.errorhandler(MotoboyNaoEncontrado)
def _motoboy_inexistente(_erro):
    return jsonify({"ok": 0, "erro": "Motoboy não encontrado."}), 404


@bp.app_errorhandler(400)
def _requisicao_invalida(erro):
    return jsonify({"ok": 0, "erro": erro.description}), 400


# --- Acesso pela internet (túnel ngrok/cloudflared) ---
# Pelo túnel só os celulares precisam entrar: o painel e o resto da API ficam na rede da loja.
ROTAS_EXTERNAS = frozenset({"/api/gps/owntracks", "/api/health"})
_CABECALHOS_PROXY = ("X-Forwarded-For", "Forwarded", "X-Real-IP", "CF-Connecting-IP")


# Veio da internet? Cabeçalho de proxy (túnel/Caddy), domínio do ngrok ou IP público
def _requisicao_externa():
    """Verdadeiro se a requisição veio da internet (por túnel/proxy ou de um IP público).

    Os túneis repassam a conexão a partir do próprio computador (127.0.0.1), por isso o
    endereço de origem não basta: eles sempre acrescentam X-Forwarded-For. Um cliente não
    consegue retirar esse cabeçalho; acrescentá-lo só restringe o próprio acesso.
    """
    if any(nome in request.headers for nome in _CABECALHOS_PROXY):
        return True
    dominio = _cfg().NGROK_DOMAIN.strip().lower()
    if dominio and request.host.split(":")[0].lower() == dominio:
        return True
    try:
        ip = ipaddress.ip_address(request.remote_addr or "")
    except ValueError:
        return True
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return not (ip.is_loopback or ip.is_private or ip.is_link_local)


# Roda antes de TODA requisição: bloqueia (403) o que vem da internet, menos GPS e health.
# Na nuvem ACESSO_PAINEL_INTERNET=1 libera o painel, protegido pelo login do auth.py
@bp.before_app_request
def _proteger_acesso_externo():
    if not _requisicao_externa():
        return None
    # Na nuvem o painel abre pela internet; o login (auth.py) continua obrigatório.
    if request.path not in ROTAS_EXTERNAS and not _cfg().ACESSO_PAINEL_INTERNET:
        log.warning("Acesso externo bloqueado: %s %s", request.method, request.path)
        if request.path.startswith("/api/"):
            return jsonify({"ok": 0, "erro": "Disponível somente na rede da loja."}), 403
        return Response("O painel do GalviTracks está disponível somente na rede da loja.\n",
                        status=403, mimetype="text/plain")
    if request.path == "/api/gps/owntracks" and not _cfg().OWNTRACKS_TOKEN:
        log.warning("Posição recebida pela internet sem OWNTRACKS_TOKEN definido: recusada.")
        return jsonify({"erro": "Defina OWNTRACKS_TOKEN no servidor para receber posições pela internet."}), 403
    return None


# --- Interface ---
@bp.route("/")
def index():
    cfg = _cfg()
    usuario = g.get("usuario") or {}
    return render_template("index.html", empresa=cfg.NOME_EMPRESA, base_lat=cfg.BASE_LAT, base_lon=cfg.BASE_LON,
                           usuario={k: usuario.get(k) for k in ("id", "nome", "usuario", "perfil")})


# Saúde do servidor: usado pelo healthcheck do Docker
@bp.route("/api/health")
def health():
    return jsonify({"status": "ok"})


# Lista dos motoboys (nome, cor e Tracker ID do OwnTracks)
@bp.route("/api/motoboys")
def motoboys():
    return jsonify([{"id": m["id"], "nome": m["nome"], "cor": m["cor"], "tid": str(m["tid"])}
                    for m in _frota().motoboys.values()])


# --- Frota / rota ---
def _avaliar_estado(snapshot, banco, cfg):
    base = {"lat": cfg.BASE_LAT, "lon": cfg.BASE_LON}
    return alertas.avaliar_frota(snapshot, banco.listar_clientes(), base, cfg)


def _estado_com_alertas():
    frota, banco, cfg = _frota(), _banco(), _cfg()
    return frota.snapshot_com_versao(lambda dados: _avaliar_estado(dados, banco, cfg))[1]


# Polling: o painel consulta a cada 2 s quando o SSE não está disponível
@bp.route("/api/estado")
def estado():
    return jsonify(_estado_com_alertas())


# Tempo real (SSE): limita as conexões abertas (STREAM_MAX) e devolve a vaga quando a aba fecha
@bp.route("/api/stream")
def stream():
    frota, banco, cfg = _frota(), _banco(), _cfg()
    liberar = current_app.extensions["radar"]["streams"].reservar()
    if liberar is None:
        return jsonify({"erro": "Limite de streams atingido; use /api/estado."}), 503, {"Retry-After": "3"}
    resposta = Response(
        eventos(frota, lambda dados: _avaliar_estado(dados, banco, cfg), liberar,
                desconectado=request.environ.get("waitress.client_disconnected", lambda: False)),
        content_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
    resposta.call_on_close(liberar)  # cobre inclusive gerador fechado antes do primeiro next()
    return resposta


# Contadores do topo do painel: em rota, disponíveis, com alerta e totais do dia
@bp.route("/api/resumo")
def resumo():
    snapshot = _estado_com_alertas()
    return jsonify({"em_rota": sum(m["status"] == "EM_ROTA" for m in snapshot.values()),
                    "livres": sum(m["status"] == "LIVRE" for m in snapshot.values()),
                    "com_alerta": sum(bool(m["alertas"]) for m in snapshot.values()),
                    **_banco().resumo_dia()})


# Alertas da frota, do mais grave para o mais leve
@bp.route("/api/alertas")
def lista_alertas():
    """Alertas ativos de toda a frota, do mais grave para o mais leve."""
    saida = [
        {**a, "moto_id": int(mid), "motoboy": dados["nome"]}
        for mid, dados in _estado_com_alertas().items()
        for a in dados["alertas"]
    ]
    ordem = {nivel: i for i, nivel in enumerate(("critico", "alerta", "aviso"))}
    return jsonify(sorted(saida, key=lambda a: ordem[a["nivel"]]))


# Rotas da entrega: só validam a entrada; a regra de negócio fica no frota.py
# Adiciona uma parada na rota do motoboy
@bp.route("/api/add", methods=["POST"])
def adicionar_parada():
    d = _json()
    ok = _frota().adicionar_parada(_campo(d, "id", int), _campo(d, "nome"), _campo(d, "lat", float), _campo(d, "lon", float))
    return jsonify({"ok": int(ok)})


# Remove uma parada
@bp.route("/api/rm", methods=["POST"])
def remover_parada():
    d = _json()
    ok = _frota().remover_parada(_campo(d, "id", int), _campo(d, "idx", int))
    return jsonify({"ok": int(ok)})


# Reordena as paradas pelo vizinho mais próximo
@bp.route("/api/otimizar", methods=["POST"])
def otimizar():
    ok = _frota().otimizar(_campo(_json(), "id", int))
    return jsonify({"ok": int(ok)})


# Sai para a entrega: o frota.iniciar exige o nº da nota e pelo menos uma parada
@bp.route("/api/start", methods=["POST"])
def iniciar():
    d = _json()
    ok = _frota().iniciar(_campo(d, "id", int), str(d.get("nota", "")).strip())
    return jsonify({"ok": int(ok)})


# Finaliza a entrega e grava a viagem no histórico
@bp.route("/api/end", methods=["POST"])
def finalizar():
    viagem = _frota().finalizar(_campo(_json(), "id", int), registrar=_banco().registrar_viagem)
    return jsonify({"ok": int(bool(viagem))})


# Trajeto e tempo pelo OSRM (ou estimativa offline se o serviço cair)
@bp.route("/api/calc", methods=["POST"])
def calcular():
    paradas = _json().get("stops", [])
    try:
        paradas = [{"lat": float(p["lat"]), "lon": float(p["lon"])} for p in paradas]
        if any(not -90 <= p["lat"] <= 90 or not -180 <= p["lon"] <= 180 for p in paradas):
            raise ValueError("Coordenadas inválidas")
    except (KeyError, TypeError, ValueError):
        abort(400, description="Lista de paradas inválida.")
    cfg = _cfg()
    return jsonify(roteamento.calcular_rota(paradas, {"lat": cfg.BASE_LAT, "lon": cfg.BASE_LON}, cfg))


# Busca de endereço no Nominatim
@bp.route("/api/buscar")
def buscar():
    q = request.args.get("q", "").strip()
    return jsonify(roteamento.buscar_endereco(q, _cfg()) if q else [])


# --- GPS (OwnTracks, modo HTTP) ---
def _owntracks_autorizado():
    """Se OWNTRACKS_TOKEN estiver definido, exige-o como senha (HTTP Basic) ou header X-Token."""
    token = _cfg().OWNTRACKS_TOKEN
    if not token:
        return True
    auth = request.authorization
    enviado = (auth.password if auth else None) or request.headers.get("X-Token", "")
    return hmac.compare_digest(str(enviado), token)


# Converte para número sem quebrar: texto inválido, NaN ou infinito viram None
def _numero(valor):
    try:
        numero = float(valor)
        return numero if math.isfinite(numero) else None
    except (TypeError, ValueError, OverflowError):
        return None


# Recebe a posição do celular: token -> valida -> bateria -> filtro de GPS -> grava a trilha.
# Responde sempre [] (o OwnTracks espera uma lista; erro faria o app reenviar a leitura ruim)
@bp.route("/api/gps/owntracks", methods=["POST"])
def gps_owntracks():
    if not _owntracks_autorizado():
        return jsonify({"erro": "Não autorizado."}), 401
    d = request.get_json(silent=True) or {}
    if not isinstance(d, dict) or d.get("_type") != "location":
        return jsonify([])  # OwnTracks espera uma lista (vazia) como resposta
    frota = _frota()
    mid = frota.id_por_tid(d.get("tid", ""))
    lat, lon = _numero(d.get("lat")), _numero(d.get("lon"))
    if mid is None or lat is None or lon is None or not -90 <= lat <= 90 or not -180 <= lon <= 180:
        log.info("OwnTracks: leitura ignorada (tid=%r).", d.get("tid"))
        return jsonify([])
    # bs (battery status) do OwnTracks: 2 = carregando, 3 = carga completa (na tomada)
    status_bateria = _numero(d.get("bs"))
    frota.registrar_contato(
        mid,
        bateria=_numero(d.get("batt")),
        carregando=None if status_bateria is None else status_bateria in (2, 3),
    )
    registro = frota.atualizar_posicao(mid, lat, lon, d.get("tst"), precisao_m=_numero(d.get("acc")),
                                       vel_dispositivo=_numero(d.get("vel")), curso=_numero(d.get("cog")), detalhes=True)
    if registro is None:
        log.info("OwnTracks: leitura descartada pelo filtro (moto %s, acc=%s).", mid, d.get("acc"))
    else:
        _banco().registrar_posicao(**registro)
    return jsonify([])


# Trilha de um motoboy num dia (ou últimas 24 h), usada no replay; simplificar=1 reduz os pontos
@bp.route("/api/tracklog")
def tracklog():
    try:
        mid = int(request.args.get("id", 0))
    except ValueError:
        abort(400, description="ID inválido.")
    _frota().validar_id(mid)
    data = request.args.get("data")
    if data:
        try:
            inicio = datetime.strptime(data, "%Y-%m-%d")
            ts_inicio, ts_fim = int(inicio.timestamp()), int((inicio + timedelta(days=1)).timestamp())
        except (ValueError, OSError, OverflowError):
            abort(400, description="Data inválida (use AAAA-MM-DD).")
    else:
        ts_fim = int(time.time()) + 1
        ts_inicio = ts_fim - 86400
    pontos = _banco().trilha(mid, ts_inicio, ts_fim)
    return jsonify(geo.simplificar_trilha(pontos) if request.args.get("simplificar") == "1" else pontos)


# --- Clientes ---
@bp.route("/api/clientes")
def clientes():
    return jsonify(_banco().listar_clientes())


@bp.route("/api/save_cli", methods=["POST"])
def salvar_cliente():
    d = _json()
    cid = _banco().salvar_cliente(_campo(d, "nome"), _campo(d, "lat", float), _campo(d, "lon", float))
    _frota().notificar()
    return jsonify({"ok": 1, "id": cid})


@bp.route("/api/update_client", methods=["POST"])
def atualizar_cliente():
    d = _json()
    _banco().atualizar_cliente(_campo(d, "id", int), _campo(d, "nome"), str(d.get("telefone", "")).strip())
    _frota().notificar()
    return jsonify({"ok": 1})


# Cor do pino do cliente, no formato #rrggbb
@bp.route("/api/update_color", methods=["POST"])
def atualizar_cor():
    d = _json()
    cor = _campo(d, "cor")
    if not (cor.startswith("#") and len(cor) == 7):
        abort(400, description="Cor deve estar no formato #rrggbb.")
    _banco().atualizar_cor_cliente(_campo(d, "id", int), cor)
    _frota().notificar()
    return jsonify({"ok": 1})


@bp.route("/api/apagar_cliente", methods=["POST"])
def apagar_cliente():
    _banco().apagar_cliente(_campo(_json(), "id", int))
    _frota().notificar()
    return jsonify({"ok": 1})


# --- Histórico e relatórios ---
@bp.route("/api/get_historico")
def historico():
    return jsonify(_banco().historico(request.args.get("inicio"), request.args.get("fim")))


@bp.route("/api/indicadores")
def indicadores():
    return jsonify(_banco().indicadores(request.args.get("inicio"), request.args.get("fim")))


# Proteção contra fórmula maliciosa no Excel (=, +, -, @): o ' faz o Excel tratar como texto
def _texto_seguro(v):
    """Evita que o Excel interprete texto digitado (nome, nota) como fórmula."""
    return "'" + v if isinstance(v, str) and v.startswith(("=", "+", "-", "@")) else v


# Cabeçalho da planilha em negrito branco sobre o roxo da Galvitech
def _cabecalho_excel(linha):
    for celula in linha:
        celula.font = Font(bold=True, color="FFFFFF")
        celula.fill = PatternFill("solid", fgColor="401F71")


# Aba "Indicadores" do Excel: viagens, tempo e km por motoboy
def _aba_indicadores(wb, inicio, fim):
    dados = _banco().indicadores(inicio, fim)
    ws = wb.create_sheet("Indicadores")
    periodo = (f"{inicio or 'início'} a {fim or 'hoje'}" if inicio or fim else "todo o histórico")
    ws.append([f"Indicadores por motoboy · {periodo}"])
    ws["A1"].font = Font(bold=True, size=13)
    ws.append([])
    colunas = [
        ("motoboy", "Motoboy", 20, None),
        ("viagens", "Viagens", 10, "0"),
        ("destinos", "Destinos", 10, "0"),
        ("destinos_por_viagem", "Destinos por viagem", 12, "0.00"),
        ("tempo_medio_min", "Tempo médio de rota (min)", 14, "0.0"),
        ("tempo_total_min", "Tempo total em rota (min)", 14, "0"),
        ("km", "Km rodados (GPS)", 12, "0.00"),
        ("km_por_viagem", "Km por viagem", 12, "0.00"),
        ("viagens_com_km", "Viagens com trilha GPS", 12, "0"),
    ]
    ws.append([titulo for _, titulo, _, _ in colunas])
    _cabecalho_excel(ws[3])
    for g in dados["motoboys"] + [dados["total"]]:
        ws.append([_texto_seguro(g[chave]) if g[chave] is not None else "—" for chave, _, _, _ in colunas])
        for celula, (_, _, _, formato) in zip(ws[ws.max_row], colunas):
            if formato:
                celula.number_format = formato
    for celula in ws[ws.max_row]:
        celula.font = Font(bold=True)
    ws.append([])
    ws.append(["Tempo de rota: da saída à chegada. Km: soma da trilha GPS de cada viagem; viagens sem trilha "
               "(celular sem enviar posição ou trilha com mais de 90 dias) não entram no km."])
    for (_, _, largura, _), letra in zip(colunas, "ABCDEFGHI"):
        ws.column_dimensions[letra].width = largura
    ws.freeze_panes = "B4"


# Modo demonstração (botão escondido do gestor): motoboys virtuais pelas ruas, sem gravar no banco
@bp.route("/api/simulacao", methods=["GET", "POST"])
def simulacao():
    from .auth import exigir_gestor

    recusa = exigir_gestor()
    if recusa:
        return recusa
    sim = current_app.extensions["radar"]["simulacao"]
    if request.method == "POST":
        d = _json()
        if d.get("acao") == "parar":
            sim.parar()
        else:
            minutos = _campo(d, "minutos", int) if "minutos" in d else 120
            if not 1 <= minutos <= 240:
                return jsonify({"ok": 0, "erro": "Duração entre 1 e 240 minutos."}), 400
            if not sim.iniciar(minutos):
                return jsonify({"ok": 0, "erro": "Nenhum motoboy livre (sem rota e sem celular ativo) para simular."})
    return jsonify({"ok": 1, **sim.status()})


# Gera o Excel em memória (BytesIO, sem arquivo no disco) com as abas Histórico e Indicadores
@bp.route("/baixar_excel")
def baixar_excel():
    inicio, fim = request.args.get("inicio"), request.args.get("fim")
    linhas = _banco().historico(inicio, fim)
    colunas = [
        ("data_viagem", "Data"),
        ("motoboy", "Motoboy"),
        ("numero_nota", "Nota / Pedido"),
        ("destinos", "Destinos"),
        ("hora_saida", "Saída"),
        ("hora_chegada", "Chegada"),
    ]
    wb = Workbook()
    ws = wb.active
    ws.title = "Histórico"
    ws.append([titulo for _, titulo in colunas])
    _cabecalho_excel(ws[1])
    for linha in linhas:
        ws.append([_texto_seguro(linha.get(chave) or "") for chave, _ in colunas])
    for letra, largura in zip("ABCDEF", (12, 20, 16, 60, 10, 10)):
        ws.column_dimensions[letra].width = largura
    ws.freeze_panes = "A2"
    _aba_indicadores(wb, inicio, fim)

    saida = io.BytesIO()
    wb.save(saida)
    saida.seek(0)
    nome = f"historico_entregas_{datetime.now():%Y%m%d}.xlsx"
    return send_file(
        saida,
        as_attachment=True,
        download_name=nome,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
