# CLAUDE.md: contexto do projeto GalviTracks

Guia para o Claude (ou qualquer pessoa) continuar o trabalho com o contexto completo. Leia junto com o `README.md` e o `docs/cronograma.md`.

## O projeto

- **GalviTracks**: sistema de rastreamento de motoboys em tempo real da **Radar Auto Peças** (Jaraguá do Sul/SC), desenvolvido pela **Galvitech Ltda**.
- É o **projeto final (portfólio) de Engenharia de Software** do André Gustavo Specht (Católica de SC, 8º período, 2026/2, Prof.ª Jessica Aline Karsten). **Apresentação em 04/12/2026.** Não é TCC monográfico: **não há artigo, SUS nem cronometragem** (decisão de 25/11/2026; os materiais de avaliação foram removidos e continuam no histórico do git, commit `99c3fe5`). Não invente dados de avaliação.
- Repositório: https://github.com/AndreeSpecht/GalviTracks (renomeado de `rastreamento-motoboys-galvitech` em 06/11/2026; o GitHub redireciona o nome antigo). Branch principal: `main`.
- Pasta local no PC da loja: `C:\Users\radar\OneDrive\Desktop\GalviTracks` (Windows 11, dentro do OneDrive). Substituiu a pasta antiga `RadarPecas_Instalador`.
- Escopo: só o rastreamento. Sistema independente, sem integração com outros sistemas da loja; clientes cadastrados no próprio sistema e nº da nota digitado à mão.

## Arquitetura

```
Celular (app OwnTracks, modo HTTP) --POST /api/gps/owntracks--> túnel ngrok --> servidor Python
Servidor: Flask + waitress (run.py), estado da frota em memória + data/sessao.json, SQLite (data/radar.db, WAL)
Painel web: Leaflet + módulos ES, tempo real por SSE (/api/stream) com volta ao polling de 2 s
Rotas: OSRM público (fallback offline por Haversine) · Endereços: Nominatim · Tiles: OpenStreetMap (CARTO exige chave)
```

| Caminho | Conteúdo |
|---|---|
| `radar_tracker/__init__.py` | `create_app(config, motoboys)`, `__version__ = "0.9.0"` |
| `radar_tracker/api.py` | todas as rotas, OwnTracks, Excel e o **bloqueio de acesso externo** (`_proteger_acesso_externo`) |
| `radar_tracker/config.py` | `Config` lida do `.env`; `carregar_motoboys()` (`config/motoboys.json` ou o `.example`) |
| `radar_tracker/frota.py` | estado dos motoboys, filtro de GPS, sessão gravada em segundo plano |
| `radar_tracker/db.py` | SQLite: esquema, migrações, retenção da trilha |
| `radar_tracker/stream.py` | SSE (`Streams`, `eventos`) |
| `radar_tracker/alertas.py` | sem sinal, parado fora de cliente, bateria baixa |
| `radar_tracker/simulacao.py` | modo demonstração escondido (gestor: 5 cliques no logo ou Ctrl+Alt+D): motoboys virtuais pelas ruas, sem gravar no banco |
| `radar_tracker/geo.py`, `roteamento.py` | haversine, vizinho mais próximo, OSRM/Nominatim |
| `radar_tracker/static/js/main.js` | entrada do painel (módulos: mapa, marcadores, tempo-real, rota, busca, clientes, historico, replay, resumo, notificacoes, ui...) |
| `radar_tracker/static/css/app.css` | design system com a identidade Galvitech (tokens do ERP de oficinas), tema claro/escuro |
| `run.py` | ponto de entrada; `criar_servidor()` configura o waitress |
| `scripts/simular_motoboy.py` | simulador do OwnTracks (`--tid`, `--todos`, `--token`, `--usuario`/`--senha` (o painel exige login), `--bateria`, `--parar-por`, `--cair-sinal`) |
| `scripts/seed_demo.py` | clientes fictícios |
| `scripts/verificar_stream.py` | verificação real do SSE com waitress |
| `scripts/windows/launcher/` | código-fonte do `GalviTracks.exe` (`GalviTracks.cs`, C# 5) + `compilar.bat` |
| `scripts/windows/tunel_ngrok.bat` | abre só o túnel |
| `scripts/docs/` | gerador do cronograma: `dados.js` (fonte) + `gerar.js` → `.docx` e `.md` |
| `scripts/docs/cena_demo.py`, `capturas_readme.py` | regeneram as imagens do README em `docs/img/` (cena isolada na porta 5098 com cópia do banco + Playwright com o Edge; Playwright e Pillow ficam num venv à parte) |
| `tests/` | pytest (161 testes, cobertura 95%); `tests/frontend/`: 56 testes do painel com node:test + jsdom (`npm test`, `npm run cobertura`: 36%) |

Documentação: `docs/` (instalacao, requisitos, arquitetura, api, banco-de-dados, desenvolvimento, cronograma) e `CHANGELOG.md`.

## GalviTracks.exe (Windows)

- Fica na raiz e é versionado. Um clique: na primeira vez cria o `.venv` e instala as dependências (refaz quando o hash do `requirements.txt` muda), copia `.env.example`/`motoboys.example.json` se faltarem, abre o túnel ngrok, sobe `run.py` e abre o painel. Fechar a janela encerra tudo (job object por processo filho). Se já estiver rodando, só abre o painel.
- Opções: `--sem-tunel`, `--sem-navegador`.
- O túnel só abre se `NGROK_DOMAIN` (no `.env`) **e** `OWNTRACKS_TOKEN` (no `.env.local` ou `.env`) estiverem definidos, existir `tools\ngrok.exe` (ou ngrok no PATH) e o ngrok tiver authtoken. Log em `data\ngrok.log`.
- **Primeira execução num PC:** se falta o `OWNTRACKS_TOKEN`, o exe pergunta e grava em `.env.local`; se o `ngrok.yml` (`%LOCALAPPDATA%\ngrok\ngrok.yml`, `~\.ngrok2`, `~\.config\ngrok` ou `NGROK_AUTHTOKEN`) não tem authtoken, abre a página do token e roda `ngrok config add-authtoken`. Leitura mascarada com `*`; com stdin redirecionado usa `ReadLine` (dá para testar com `printf 'senha\n' | ./GalviTracks.exe`). Enter pula e abre só o painel.
- **Recompilar depois de mudar o `.cs`**: no PowerShell, `& cmd.exe /c "C:\Users\radar\OneDrive\Desktop\GalviTracks\scripts\windows\launcher\compilar.bat"` (usa o `csc.exe` do .NET Framework 4; só C# 5, sem interpolação de string `$""`). `cmd //c compilar.bat` pelo Git Bash não funciona.

## Identidade visual (25/11/2026)

- O GalviTracks é um complemento do ERP de oficinas da Galvitech (repositório privado `Galvitech/sistema-mecanica`, `admin-frontend`: React + Tailwind + shadcn/ui) e deve ter a **mesma aparência**. Os tokens de `app.css` (seção 1) vêm do `src/index.css` do ERP: primary `#401F71` (264 57% 28%), primary-foreground `#E3D7F4`, secondary `#CEB7F0`, tertiary `#CD37BE`, border `#E5E5E5`, muted `#F5F5F5`, sidebar `#FAFAFA`, sidebar-accent `#F4F4F5`/`#7340BF`, radius 0.5rem, fonte Inter. O tema escuro usa os tokens do `Galvitech/galvi-controle` (fundo `#0E0B14`, primary `#B99AF0`), porque o escuro do ERP é o padrão do shadcn, sem a marca.
- Esqueleto igual ao `internal-layout.tsx` do ERP: menu lateral (`.nav`, 16rem, recolhe para 3rem com `:root.nav-recolhida`, Ctrl+B; gaveta `:root.nav-aberta` no celular) + `.inset` com cabeçalho de 64 px (gatilho, separador, trilha). Ícones e botões de ícone em roxo, como o `svg, button { text-primary }` do ERP.
- Logo: `radar_tracker/static/img/galvi.svg` (cópia do `galvi_rounded.svg` do ERP).
- Conferência visual: Playwright com o Edge instalado (`channel="msedge"`) num venv temporário; o `--screenshot` do Edge headless trava por causa do SSE.

## Segurança (estado em 06/11/2026)

- Pelo túnel só passam `/api/gps/owntracks` e `/api/health`; todo o resto (painel, API, estáticos) responde **403**. A requisição conta como externa se tiver `X-Forwarded-For`/`Forwarded`/`X-Real-IP`/`CF-Connecting-IP`, se o `Host` for o `NGROK_DOMAIN` ou se o IP de origem for público. Loopback e IPs privados (rede da loja) continuam liberados.
- Pela internet o `OWNTRACKS_TOKEN` é obrigatório (senha do HTTP Basic do OwnTracks ou header `X-Token`); sem ele o servidor responde 403 a posições externas.
- **Importante:** o waitress apaga cabeçalhos de proxy por padrão. `criar_servidor()` usa `clear_untrusted_proxy_headers=False`; sem isso o bloqueio não funciona em produção. O teste `test_waitress_repassa_cabecalho_do_tunel` protege isso.
- Validado em 06/11 com túnel ngrok real (domínio da conta: `unhasty-leighton-grouty.ngrok-free.dev`).
- **Login de operador** (`radar_tracker/auth.py`, 25/11/2026): todas as rotas exigem sessão, exceto login, primeiro acesso, `/api/health`, OwnTracks e `/static/`. Ordem dos `before_app_request`: primeiro o bloqueio externo (`api.py`), depois o login (`auth.py`), definida pela ordem de registro dos blueprints em `create_app`. `ACESSO_PAINEL_INTERNET=1` (nuvem) libera o painel pela internet com login. Nos testes, o fixture `client` já vem logado como gestor e `anonimo` vem sem login; o hash de teste usa pbkdf2 barato.
- Os usuários (com hash scrypt das senhas) ficam no `data/radar.db`. Desde 26/11/2026 o banco **não é mais versionado** (o oficial está na nuvem); versões antigas continuam no histórico do git.

## Dados e configuração no repositório

- O repositório é **público** e versiona `.env`, `config/motoboys.json` e `tools/ngrok.exe`. O `data/radar.db` foi versionado de 11/11 a 26/11/2026 (decisão do André); no corte para a nuvem saiu do git (`git rm --cached`, `.gitignore`), e o banco oficial é o da VM (`~/GalviTracks/data/radar.db`, backups diários em `data/backup/`).
- `_legado_local/oficinas.db` (banco do sistema antigo, mesmas 83 oficinas do `radar.db`) também é versionado, como cópia de segurança, a pedido do André (25/11/2026).
- Continuam fora do git: `data/*.db-wal`, `data/*.db-shm`, `data/ngrok.log`, `data/sessao.json`, `tools/cloudflared.exe` (68 MB, não usado pelo launcher), `Entrega_Professora/`, o resto de `_legado_local/`, `.venv/`, `scripts/docs/node_modules/`.
- **Nunca commitar segredos** no `.env`: nem o authtoken do ngrok (daria a qualquer um o domínio da loja e as posições dos motoboys) nem o `OWNTRACKS_TOKEN` real. O authtoken do ngrok fica no `ngrok.yml` de cada PC (`tools\ngrok.exe config add-authtoken ...`). O `OWNTRACKS_TOKEN` fica no `.env.local` (fora do git, prioridade sobre o `.env`; `config.carregar_arquivos_env()`), criado pelo exe na primeira execução de cada PC.
- Clonar em outro PC: seção "Usar em outro PC" do README; copiar o banco da nuvem: seção "Em produção".
- **Nunca use `data/radar.db` em testes ou experimentos.** Para subir um servidor de teste isolado:
  ```bash
  PASTA_DADOS=<pasta temporária> DB_PATH=<pasta>/t.db ARQUIVO_SESSAO=<pasta>/s.json \
    .venv/Scripts/python run.py --no-browser --port 5099
  ```
  (variáveis de ambiente têm prioridade sobre o `.env`).

## Comandos

```bash
.venv/Scripts/python -m pytest -q          # testes (instale antes: pip install -r requirements-dev.txt)
.venv/Scripts/python run.py                # servidor em http://127.0.0.1:5000
.venv/Scripts/python scripts/simular_motoboy.py --todos --usuario SEU_USUARIO
cd scripts/docs && npm install && npm run gerar   # regenera docs/Cronograma_Entregas.docx e docs/cronograma.md
```

- O `python` global não existe no PATH deste PC (abre a Microsoft Store); use sempre `.venv/Scripts/python`.
- No Windows teste com `http://127.0.0.1:PORTA`, **não** `localhost` (tenta IPv6 primeiro; cada conexão fica 0,2–2 s mais lenta).
- Testes: a fixture `cfg` em `tests/conftest.py` aponta tudo para `tmp_path` e zera `OWNTRACKS_TOKEN`/`NGROK_DOMAIN`; a rede é bloqueada (`requests.get` falha), o que também valida o modo offline. Em testes de IP público, não use faixas TEST-NET (198.51.100.0/24 etc.): o Python as considera `is_private`.
- CI: GitHub Actions em Ubuntu e Windows, Python 3.10, 3.12 e 3.13 (`.github/workflows/testes.yml`).

## Convenções

- Tudo em **português**: código, comentários, docs, commits.
- Commits no padrão Conventional Commits em português: `feat:`, `fix:`, `docs:`, `test:`, `perf:`, `style:`, `chore:`, `ci:`.
- Trabalhar em branch `feat/...` e fazer merge com `--no-ff` (`Merge branch 'feat/x': descrição`).
- **Só fazer push quando o André pedir.**
- O cronograma é gerado: edite `scripts/docs/dados.js` (e textos em `gerar.js`) e regenere; não edite `docs/cronograma.md` à mão.
- Ao mudar funcionalidade, atualizar README, `docs/` e `CHANGELOG.md` (seção `[Não lançado]`).

## Histórico recente

- **Até 02/10/2026**: semanas 1 a 9 (requisitos, arquitetura, GPS, rotas, v0.8.0, alertas).
- **06/11/2026, sessão anterior**: backend em tempo real (SSE, `/api/resumo`, sessão agrupada, WAL, saneamento de timestamps), painel novo em módulos ES com design system, `GalviTracks.exe` (substituiu `instalar.bat`/`iniciar.bat`).
- **06/11/2026, esta sessão**:
  1. Repositório renomeado para `GalviTracks` (referências, `pyproject.toml` → `galvitracks`, User-Agent do Nominatim `GalviTracks/0.8`).
  2. Cronograma replanejado: semanas 10–12 registradas como entregues (10 tempo real, 11 painel, 12 GalviTracks.exe), com observação de que foram publicadas em 06/11. **Confirmação de entrega por parada retirada do escopo** (trabalho futuro). Login passou para a semana 13. Milestones do GitHub ajustados: 10–12 fechados; issues #34–#36 fechadas como "not planned"; #38 concluída; #37 e #39 (indicadores por motoboy, Excel com indicadores) abertas **sem milestone**; #40–#42 (login, perfis, proteção da API) movidas para o milestone da semana 13.
  3. Segurança do túnel (merge `da5b4c5`): bloqueio do acesso externo, token obrigatório pela internet, exe e `tunel_ngrok.bat` não abrem túnel sem token, correção do waitress, 22 testes novos.

- **11/11/2026**: o André pediu que o clone funcione em qualquer PC com os dados. Versionados `data/radar.db`, `.env`, `config/motoboys.json` e `tools/ngrok.exe` (repositório público, por decisão dele). README ganhou a seção "Usar em outro PC" (clonar, `git pull` antes de usar, commit do `data/radar.db` depois, um PC por vez). `.env.local` para senhas e perguntas da primeira execução no `GalviTracks.exe` (branch `feat/primeira-execucao`).

## Pendências e próximos passos (por prioridade)

1. **Servidor na nuvem: no ar desde 26/11/2026** em https://galvitracks.com.br. VM Oracle Cloud `VM.Standard.A1.Flex` (1 OCPU, 6 GB, Oracle Linux 9, usuário `opc`, IP 146.235.57.243), conta Pay As You Go com o CNPJ da Galvitech; chave SSH em `~/.ssh/galvitracks_oracle`. A pasta `~/GalviTracks` na VM **não é um clone git** (arquivos copiados); para atualizar, copie os arquivos alterados e rode `docker compose up -d --build` (ou `caddy reload` para o Caddyfile). DNS no registro.br (zona do próprio registro.br, registros A para `@` e `www`; o Caddy só atende o domínio sem `www`). O André pretende manter a VM cerca de um mês: antes de desligar, trazer o banco para o PC. Pendente: confirmar que a instância paga E3.Flex criada por engano foi encerrada.
2. **Primeiro uso real do túnel**: o André abre o `GalviTracks.exe`, digita a senha dos celulares (vai para o `.env.local`), coloca a mesma senha no OwnTracks dos motoboys e testa um motoboy real com dados móveis. As perguntas da primeira execução foram testadas em 11/11 numa cópia do projeto (senha, authtoken com o `ngrok.yml` removido e restaurado, e Enter para pular).
3. **Homologação na loja**: a release **v0.9.0** foi publicada em 25/11/2026 sem a homologação formal; quando o operador conferir o sistema, marcar o M3 e a semana 14 como concluídos em `scripts/docs/dados.js`. Na **v1.0.0** (#59, 04/12): subir `__version__`, `pyproject.toml`, o User-Agent do Nominatim (`roteamento.py`) e o selo do README, mover o `[Não lançado]` do CHANGELOG e publicar com `gh release create`.
4. Demonstração com **um celular real** pelo túnel (semana 15), ajustes (16), material do portfólio: capturas e vídeo (17), **v1.0.0** e apresentação (18, 04/12).
5. Menores: a seção "Situação atual" do `.docx` gerado cita 83 testes (atualizar no próximo `npm run gerar`); `send_bytes` do waitress gera DeprecationWarning nos testes.
