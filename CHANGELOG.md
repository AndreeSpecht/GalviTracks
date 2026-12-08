# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). O projeto usa [versionamento semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Modo demonstração
- Botão escondido do gestor (5 cliques rápidos no logo ou Ctrl+Alt+D) que coloca os motoboys livres para fazer entregas virtuais por até 4 horas (padrão 2 h): sorteiam de 2 a 4 clientes, seguem as ruas pelo OSRM, aceleram nas retas, freiam nas curvas, param em semáforos e alguns minutos em cada cliente, voltam para a loja e saem de novo.
- As posições passam pelo mesmo filtro de GPS, alertas e SSE do OwnTracks, mas **não são gravadas** (nem trilha nem histórico). Motoboy com rota montada ou celular ativo nos últimos 5 minutos fica de fora.
- `GET/POST /api/simulacao` (só gestor), `radar_tracker/simulacao.py`, `static/js/simulacao.js`, 4 testes novos.

### Testes do frontend
- 56 testes dos módulos do painel com `node:test` e jsdom (`tests/frontend/`): API, tempo real (SSE e polling), busca, diálogos e formulários, resumo, gestão de usuários e proteção contra XSS. Cobertura medida com o c8 (`npm run cobertura`), contando todos os arquivos JS: 36%. Novo job `frontend` no GitHub Actions.

### Servidor na nuvem
- `Dockerfile` (x86 e ARM) e `compose.yml` com o app, o **Caddy** (HTTPS automático pelo Let's Encrypt, SSE sem buffer) e um serviço de **backup diário** às 3h (`scripts/backup_banco.py`, últimos 14 dias).
- `PROXIES_CONFIAVEIS`: o limite de tentativas de login usa o IP real informado pelo proxy reverso, só quando a conexão vem de um proxy confiável.
- `deploy/preparar_vm.sh` (Docker, firewall da Oracle, swap e fuso) e o passo a passo em `docs/nuvem.md`, do domínio aos celulares.
- Em produção em https://galvitracks.com.br (Oracle Cloud). O `data/radar.db` **deixou de ser versionado**: o banco oficial fica no servidor (clientes reais e senhas com hash não vão mais para o repositório público). README: seção "Em produção" e "Usar em outro PC" sem sincronização do banco pelo Git.
- Corrigido: o mapa ficava bloqueado (403) pelo OpenStreetMap atrás do Caddy, porque o `Referrer-Policy: same-origin` não enviava o Referer exigido pelos servidores de tiles.

### Indicadores por motoboy (#37, #39)
- Histórico ganhou a visão **Por motoboy**: viagens, destinos por viagem, tempo médio e total em rota e km rodados no período, com linha de total da frota.
- Km calculado pela trilha GPS gravada entre a saída e a chegada de cada viagem; viagens sem trilha não entram no km, e o painel informa quantas tinham.
- `GET /api/indicadores` com os mesmos filtros do histórico.
- O Excel exportado tem a aba **Indicadores** além do histórico; cabeçalhos no roxo da Galvitech.

### Corrigido
- Diálogos com tabela larga (histórico) ficavam mais largos que a tela do celular; agora a tabela rola dentro do diálogo.

## [0.9.0] - 2026-11-25 (semanas 9 a 13)

Publicada antes da homologação formal com o operador da loja, que continua pendente.

### Portfólio
- README reorganizado para apresentar o projeto: GIF de demonstração, telas (frota, rota, histórico, replay, tema escuro, login e celular), destaques técnicos e tecnologias.
- Imagens em `docs/img/`, geradas por `scripts/docs/cena_demo.py` (servidor isolado com cópia do banco e motoboys simulados) e `scripts/docs/capturas_readme.py` (Playwright).

### Correções
- `scripts/simular_motoboy.py` e `scripts/verificar_stream.py` voltaram a funcionar com o login: o simulador ganhou `--usuario`/`--senha` (ou `SIMULADOR_SENHA`) e a verificação cria um gestor temporário.

### Login de operador (semana 13)
- Painel e API exigem login; usuários na tabela `usuarios` com senha em hash scrypt (Werkzeug), perfis `gestor` e `operador`, sessão assinada de 30 dias (`SECRET_KEY` ou chave gerada em `data/chave_sessao`), cookie HttpOnly/SameSite=Lax e `COOKIE_SEGURO` para HTTPS.
- Tela de login e de primeiro acesso no visual do ERP; o primeiro acesso cria o gestor e só funciona na rede local.
- Menu do usuário no rodapé do menu lateral (Usuários, Trocar minha senha, Sair) e tela de usuários para o gestor (criar, redefinir senha, remover).
- Proteções: limite de 5 tentativas em 5 min por IP, POST de outra origem recusado, redirecionamento só para páginas do próprio sistema, sessão encerrada quando o usuário é removido.
- `ACESSO_PAINEL_INTERNET=1` libera o painel pela internet (com login) para o servidor na nuvem; o padrão continua restrito à rede da loja.
- `scripts/criar_usuario.py` para criar usuários, redefinir senhas e listar pelo terminal.
- Corrigido "Sem sinal · null" no detalhe de um motoboy que nunca enviou posição.
- 37 testes novos (145 no total).

### Identidade visual Galvitech
- Painel com a mesma aparência do ERP de oficinas da Galvitech (`sistema-mecanica`): tokens de cor do ERP (roxo `#401F71`, lavanda, magenta, cinzas neutros), Inter, raio de 8 px, sombras e componentes no estilo shadcn/ui (botões, campos, badges de status, tabelas, diálogos, toasts).
- Novo esqueleto de tela: menu lateral com os grupos Rastreamento (Mapa ao vivo, Histórico, Clientes) e Preferências (tema), usuário no rodapé, recolhível para ícones (Ctrl+B, preferência lembrada) e gaveta no celular; cabeçalho de 64 px com o botão do menu e a trilha de navegação.
- Logo e favicon da Galvi; ícones em roxo; tema escuro no roxo da marca (tokens do `galvi-controle`); replay em laranja (série 2 dos gráficos do ERP); pino da loja em roxo.

### Primeira execução em outro PC
- Banco da loja (`data/radar.db`), `.env`, `config/motoboys.json` e `tools/ngrok.exe` passam a ser versionados: um clone em qualquer PC abre com os dados.
- Senhas deste PC em `.env.local` (fora do git), com prioridade sobre o `.env`; lido pelo servidor, pelo `GalviTracks.exe` e pelo `tunel_ngrok.bat`.
- O `GalviTracks.exe` pergunta na primeira vez a senha do OwnTracks (mín. 6 caracteres, salva em `.env.local`) e o authtoken do ngrok (abre a página do token e roda `ngrok config add-authtoken`). As senhas aparecem como `*`; Enter pula e abre só o painel.
- README com a seção "Usar em outro PC". 3 testes novos (108 no total).

### Segurança do acesso pela internet
- Quem chega pelo túnel (cabeçalhos de proxy, domínio `NGROK_DOMAIN` ou IP público) só alcança `/api/gps/owntracks` e `/api/health`; painel, API e arquivos estáticos respondem 403. A rede local não muda.
- Pela internet o token do OwnTracks é obrigatório: sem `OWNTRACKS_TOKEN`, o servidor recusa as posições externas e o `GalviTracks.exe`/`tunel_ngrok.bat` não abrem o túnel.
- O waitress deixa de apagar o `X-Forwarded-For` (`clear_untrusted_proxy_headers=False`), que é como o servidor reconhece o acesso externo.
- Verificado com um túnel ngrok real; 22 testes novos, um deles com o waitress de verdade.

### Backend em tempo real, desempenho e robustez
- SSE em `/api/stream`: snapshot imediato, agrupamento de 250 ms, ping de 15 s, limite configurável/503 e polling preservado. Waitress com 24 threads configuráveis e envio de blocos pequenos.
- Estado com curso, precisão, horário de aceitação, online e versão por motoboy; velocidade suavizada por EMA, mantendo dados brutos no tracklog.
- Sessão GPS com flush em segundo plano a cada 5 s, gravação imediata de rota/status, tentativas contra bloqueios do OneDrive e flush no encerramento.
- SQLite WAL/NORMAL, conexões por thread, cache de clientes invalidado nas alterações e retenção diária da trilha (90 dias configuráveis).
- Saneamento de timestamps futuros/não numéricos, alertas no relógio do servidor, validação de coordenadas e proteção contra saltos no mesmo segundo.
- `/api/tracklog?simplificar=1` com Douglas-Peucker (~5 m), curso nos pontos e 404 para motoboy inexistente. Novo `/api/resumo` com frota, alertas, viagens e km GPS do dia.
- Histórico com início/fim Unix, duração e data de saída correta ao passar da meia-noite; migração de registros antigos. Falha SQL ao finalizar preserva a rota.
- Exportação Excel protege textos que começam como fórmulas.
- Simulador com curso/precisão variáveis, `--todos`, `--max-posicoes` e suporte a Tracker IDs personalizados via campo adicional `tid` em `/api/motoboys`.
- 40 testes novos (83 no total) e verificação real com Waitress, `curl -N`, 20 amostras de latência, frota simultânea, saturação de streams e heartbeat.
- Frontend mantido intacto para integração com a reforma paralela do painel; nenhuma dependência nova.

Planejado (ver [cronograma](docs/cronograma.md)): segurança do túnel, login de operador, homologação e avaliação em ambiente real. A confirmação de entrega por parada saiu do escopo (trabalho futuro).

### Adicionado (semana 9, 02/10/2026)
- Alertas de status no painel: **sem sinal** durante a entrega, **parado** fora de cliente e **bateria baixa** do celular.
- Endpoint `/api/alertas` e campos `alertas`, `bateria`, `carregando` e `recebido_em` em `/api/estado`.
- Bateria e indicador de alerta no ícone do motoboy e nas abas do painel.
- Simulador com cenários `--bateria`, `--parar-por` e `--cair-sinal`.
- Variáveis `ALERTA_*` no `.env` para ajustar os limites.
- 14 testes novos (43 no total).

## [0.8.0] - 2026-09-25 (entrega da semana 8)

### Adicionado
- Pacote `radar_tracker` em camadas (config, banco, frota, geo, roteamento, API, frontend).
- Filtro de leituras GPS por precisão, ordem temporal e saltos de velocidade. A velocidade informada pelo aparelho tem preferência.
- Token opcional no endpoint do OwnTracks (`OWNTRACKS_TOKEN`, via HTTP Basic ou `X-Token`).
- Identificação do motoboy pelo Tracker ID configurável em `config/motoboys.json`.
- Filtro de datas no histórico, que também vale para a exportação Excel.
- Replay de trilha com seleção de dia e traçado completo no mapa.
- Endpoints `/api/health` e `/api/motoboys`, e distância e origem (OSRM/offline) no cálculo de rota.
- Configuração por `.env`; scripts `instalar`/`iniciar` para Windows e Linux/macOS; servidor `waitress`.
- `scripts/seed_demo.py` (clientes fictícios) e `scripts/simular_motoboy.py` (simulador do OwnTracks).
- 29 testes automatizados e CI no GitHub Actions (Windows e Ubuntu).
- Documentação completa em `docs/` e cronograma de entregas em Word e Markdown.

### Corrigido
- Rota `/api/rm` registrada em duplicidade.
- Finalizar uma rota apagava nome e cor do motoboy da sessão.
- Nomes de clientes com aspas quebravam o painel (injeção de HTML).
- Termo de busca de endereço não era codificado na URL.
- Filtro de datas do relatório não tinha efeito.
- Leituras de GPS no mesmo segundo eram descartadas.

### Alterado
- Exportação Excel usa `openpyxl` diretamente (sem `pandas`).
- Leaflet atualizado para 1.9.4.
- Binários, bancos de dados e domínio do ngrok removidos do repositório.

## [0.1.0] - 2026-01-28 (protótipo V79)

### Adicionado
- Protótipo monolítico (`app_radar_pro.py`) em uso na Radar Auto Peças: rastreamento via OwnTracks, rotas OSRM com fallback, vizinho mais próximo, clientes, histórico com nota, replay e Excel.
