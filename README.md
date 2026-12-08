# GalviTracks

Rastreamento de motoboys em tempo real, montagem de rotas e histórico de entregas da **Radar Auto Peças** (Jaraguá do Sul/SC). Desenvolvido pela **Galvitech Ltda** só com tecnologias abertas, roda num servidor próprio (na nuvem, em [galvitracks.com.br](https://galvitracks.com.br), ou no computador da loja) e não depende de plataforma paga de terceiros.

[![Testes](https://github.com/AndreeSpecht/GalviTracks/actions/workflows/testes.yml/badge.svg)](https://github.com/AndreeSpecht/GalviTracks/actions/workflows/testes.yml)
![Versão](https://img.shields.io/badge/vers%C3%A3o-0.9.0-blue?style=flat-square)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-000000?style=flat-square&logo=flask&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?style=flat-square&logo=leaflet&logoColor=white)
![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-7EBC6F?style=flat-square&logo=openstreetmap&logoColor=white)

![Demonstração: login, frota em tempo real, despacho de uma rota e histórico](docs/img/demo.gif)

<sub>Demonstração com motoboys simulados: login, frota andando no mapa, rota otimizada, saída para entrega com o nº da nota e histórico.</sub>

> **Projeto final de curso (portfólio)** · Engenharia de Software · Centro Universitário Católica de Santa Catarina · 2026/2
> Autor: **André Gustavo Specht** · Professora: **Prof.ª Jessica Aline Karsten**

---

## Sumário

- [O problema e a solução](#o-problema-e-a-solução)
- [Telas](#telas)
- [Funcionalidades](#funcionalidades)
- [Destaques técnicos](#destaques-técnicos)
- [Arquitetura](#arquitetura)
- [Tecnologias](#tecnologias)
- [Início rápido](#início-rápido)
- [Em produção](#em-produção)
- [Usar em outro PC](#usar-em-outro-pc)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Configuração](#configuração)
- [Testes](#testes)
- [Desenvolvimento](#desenvolvimento)
- [Documentação](#documentação)
- [Autor](#autor)

---

## O problema e a solução

A Radar Auto Peças entrega peças às oficinas da região com motoboys próprios. O despacho era manual: o operador definia de memória a ordem das entregas, combinava o trajeto por telefone ou WhatsApp e não sabia onde cada motoboy estava. Não havia registro de quais notas saíram, com quem e quando.

O GalviTracks resolve isso com um sistema web instalado na loja:

- **o celular do motoboy vira o rastreador**, com o app gratuito OwnTracks, sem desenvolver app próprio;
- **o operador vê a frota ao vivo** no mapa, com status, velocidade, bateria e alertas;
- **a rota é montada em segundos**: busca o cliente, ordena as paradas pela mais próxima e mostra tempo e distância pelas ruas reais;
- **toda saída exige o nº da nota** e fica no histórico com motoboy, horários e destinos, exportável para Excel.

Plataformas como Vuupt, Loggi e Foody Delivery atendem parte disso, mas cobram mensalidade, guardam os dados em nuvem de terceiros e são feitas para outros setores.

## Telas

| | |
|:---:|:---:|
| ![Frota em tempo real com a rota do motoboy selecionado](docs/img/painel.png) | ![Rota montada e otimizada, pronta para sair](docs/img/rota.png) |
| **Frota ao vivo:** cartões com status, velocidade e bateria; rota do motoboy no mapa | **Montagem da rota:** paradas numeradas, ordem otimizada, tempo e distância pelo OSRM |
| ![Histórico de viagens com filtros e exportação](docs/img/historico.png) | ![Replay da trilha colorida pela velocidade](docs/img/replay.png) |
| **Histórico:** filtros por período, totais e exportação para Excel | **Replay:** reproduz o percurso do dia, colorido pela velocidade |
| ![Tema escuro com a central de alertas aberta](docs/img/escuro.png) | ![Tela de login](docs/img/login.png) |
| **Tema escuro e alertas:** bateria baixa, sem sinal e parada prolongada | **Login:** perfis gestor e operador, no visual do ERP da Galvitech |

<p align="center"><img src="docs/img/celular.png" width="260" alt="Painel no celular, com a frota em uma gaveta deslizante"><br><sub><b>No celular:</b> mapa em tela cheia e frota em gaveta deslizante</sub></p>

## Funcionalidades

| Funcionalidade | O que faz |
|-----------|-----------|
| **Rastreamento GPS em tempo real** | Mostra os motoboys no mapa com nome, velocidade e direção, a partir do app OwnTracks. Leituras imprecisas ou com saltos impossíveis são descartadas. |
| **Rotas otimizadas** | Monta a rota por cliente cadastrado, endereço ou clique no mapa. Ordena pelo vizinho mais próximo e calcula trajeto e tempo pelo OSRM, com estimativa offline se o serviço cair. |
| **Cadastro de clientes** | Clientes georreferenciados, com telefone e cor do pino, cadastrados no próprio sistema. |
| **Histórico de viagens** | Cada saída exige o nº da nota e é registrada com motoboy, horários e destinos. Filtro por período e exportação Excel. |
| **Indicadores por motoboy** | No período escolhido: viagens, destinos por viagem, tempo médio e total em rota e km rodados pela trilha GPS. Também saem numa aba do Excel. |
| **Replay de trilha** | Reproduz o percurso de um motoboy em um dia, com velocidades 1×, 4× e 16×. |
| **Alertas** | Avisa quando o motoboy fica sem sinal, parado mais de 10 min fora de um cliente ou com bateria baixa. |
| **Login e perfis** | Gestor e operador; o gestor cria e remove usuários pelo próprio painel. |

Outros detalhes do painel: tema claro e escuro, layout para celular, atalhos de teclado (`/` busca, `1`–`9` motoboy, `Esc` fecha, `Ctrl+B` menu) e a mesma identidade visual do ERP de oficinas da Galvitech (roxo `#401F71`, fonte Inter, componentes no estilo shadcn/ui).

## Destaques técnicos

- **Tempo real por Server-Sent Events:** o painel recebe o estado da frota por stream (`/api/stream`), com mudanças agrupadas em janelas de 250 ms; em ensaio com servidor real, a posição chegou ao painel em cerca de 260 ms. Se o stream cair, o painel volta sozinho à consulta a cada 2 s.
- **Filtro de GPS:** descarta leituras com precisão pior que 100 m, fora de ordem ou que impliquem mais de 150 km/h; suaviza a velocidade exibida e corrige horários inválidos do celular.
- **Segurança do túnel:** os celulares chegam ao servidor da loja por um túnel ngrok, mas só o endpoint de GPS passa por ele, e com senha; painel e API respondem 403 de fora da loja. Um teste com túnel real mostrou que o Waitress apagava o cabeçalho que identifica o acesso externo; a correção está coberta por teste.
- **Login:** senhas com hash scrypt, sessão assinada, limite de 5 tentativas em 5 min por IP e recusa de requisições de outros sites.
- **Resiliência:** a rota em andamento sobrevive a um reinício do servidor (sessão gravada de forma atômica), e o cálculo de rotas funciona offline.
- **Instalação em um clique:** o `GalviTracks.exe` (C#) cria o ambiente Python, abre o túnel, sobe o servidor e o painel; fechar a janela encerra tudo.
- **Qualidade:** 161 testes do backend (pytest, cobertura de 95%) e 56 do frontend (node:test + jsdom, cobertura de 36%), no GitHub Actions em Windows e Ubuntu (Python 3.10, 3.12 e 3.13).

## Arquitetura

```mermaid
flowchart LR
    APP["📱 Celular do motoboy<br/>App OwnTracks"]
    subgraph SRV["Servidor (Python · Flask + waitress)"]
        API["API REST<br/>radar_tracker/api.py"]
        FROTA["Frota em tempo real<br/>frota.py + sessao.json"]
        DB[("SQLite<br/>clientes · histórico · trilha")]
    end
    OSRM["OSRM + OpenStreetMap<br/>(rotas)"]
    WEB["🖥️ Painel web (Leaflet.js)<br/>operador da loja"]

    APP -- "posição GPS (HTTPS)" --> API
    WEB <-->|"REST + SSE (/api/stream)"| API
    API --> FROTA
    API --> DB
    API <-->|"trajeto e tempo"| OSRM
```

Detalhes, diagramas de estado e sequência e as decisões de projeto estão em [docs/arquitetura.md](docs/arquitetura.md).

## Tecnologias

| Camada | Tecnologia | Função |
|--------|-----------|--------|
| Geolocalização | **OwnTracks** (HTTP) | Envia a posição GPS do motoboy |
| Backend | **Python 3.10+ · Flask · waitress** | API REST, SSE, login e servidor de produção |
| Persistência | **SQLite** (WAL) | Clientes, usuários, histórico de viagens e trilhas GPS |
| Roteirização | **OSRM + OpenStreetMap** | Trajeto e tempo estimado (com fallback offline) |
| Geocodificação | **Nominatim** | Busca de endereços |
| Painel | **Leaflet.js · JavaScript (módulos ES) · CSS** | Mapa interativo e interface, sem framework |
| Relatórios | **openpyxl** | Exportação do histórico em Excel |
| Hospedagem | **Docker · Caddy · Oracle Cloud** | Servidor na nuvem com HTTPS automático e backup diário |
| Acesso dos celulares (servidor local) | **ngrok** | Túnel HTTPS até um servidor no PC da loja |
| Instalador | **C# (.NET Framework)** | `GalviTracks.exe` |
| Qualidade | **pytest · node:test · c8 · GitHub Actions** | 161 testes do backend e 56 do frontend |

## Início rápido

Pré-requisito: **Python 3.10+** ([download](https://www.python.org/downloads/); no Windows marque *Add python.exe to PATH*).

**Windows: um clique**

Abra a pasta do projeto e dê dois cliques em **`GalviTracks.exe`**. Ele faz tudo sozinho:

1. na primeira vez, cria o ambiente Python e instala as dependências (alguns minutos, só uma vez);
2. abre o túnel ngrok para os celulares, se `NGROK_DOMAIN` e `OWNTRACKS_TOKEN` estiverem configurados e o `ngrok.exe` estiver em `tools/`. Pelo túnel só os celulares entram: o painel fica restrito à rede da loja;
3. sobe o servidor e abre o painel no navegador.

Para encerrar, feche a janela do GalviTracks: o servidor e o túnel fecham junto. Se o programa já estiver aberto, um novo clique só abre o painel.

**Linux / macOS**

```bash
git clone https://github.com/AndreeSpecht/GalviTracks.git
cd GalviTracks
./instalar.sh && ./iniciar.sh
```

O painel abre em **http://127.0.0.1:5000**. Na primeira vez, a tela de **primeiro acesso** cria o gestor. Para ver um motoboy andando sem celular, monte uma rota no painel e execute:

```bash
python scripts/simular_motoboy.py --tid 0 --usuario SEU_USUARIO   # use .venv\Scripts\python no Windows
```

Instalação manual, túnel para os celulares (ngrok) e configuração do app OwnTracks estão em **[docs/instalacao.md](docs/instalacao.md)**.

**Na nuvem:** `docker compose up -d --build` sobe o GalviTracks com HTTPS automático (Caddy) e backup diário do banco. Passo a passo na Oracle Cloud, do domínio aos celulares: **[docs/nuvem.md](docs/nuvem.md)**.

## Em produção

O sistema da loja roda na nuvem (Oracle Cloud) em **https://galvitracks.com.br**, com HTTPS, login e backup diário do banco. Os celulares enviam a posição direto para lá, e o painel abre de qualquer computador ou celular com usuário e senha. Implantação, atualização e backups: **[docs/nuvem.md](docs/nuvem.md)**.

O banco da loja (`data/radar.db`) fica só no servidor e **não vai para o GitHub**: tem clientes reais e as senhas (com hash) dos usuários, e o repositório é público. Para trazer uma cópia do banco da nuvem para o PC, baixe um dos backups diários (são guardados 14 dias):

```bash
ssh -i CHAVE opc@IP_DA_VM "ls ~/GalviTracks/data/backup"
scp -i CHAVE opc@IP_DA_VM:GalviTracks/data/backup/radar_AAAA-MM-DD.db data/radar.db
```

## Usar em outro PC

Para rodar o sistema num computador (desenvolvimento, demonstração ou volta ao servidor local). Um clone novo começa com o banco vazio: a tela de **primeiro acesso** cria o gestor, e para usar os dados da loja copie o banco da nuvem (seção acima). Num computador com Windows:

**1. Instale uma vez**
- [Python 3.10 ou mais novo](https://www.python.org/downloads/): na instalação, marque **Add python.exe to PATH**.
- [Git para Windows](https://git-scm.com/download/win): pode aceitar as opções padrão.

**2. Baixe o projeto.** Abra o *Prompt de Comando* na pasta onde quer guardar (por exemplo, a Área de Trabalho) e rode:

```bat
git clone https://github.com/AndreeSpecht/GalviTracks.git
```

**3. Abra.** Dê dois cliques em `GalviTracks\GalviTracks.exe`. Na primeira vez ele instala o ambiente Python (alguns minutos); depois sobe o servidor e abre o painel.

**4. Responda às duas perguntas da primeira vez.** Na primeira execução em cada PC, a janela do GalviTracks pede duas senhas, que ficam só nesse computador e **não** vão para o GitHub:

- **Senha dos celulares:** a mesma configurada no app OwnTracks de cada motoboy (*Identificação → Senha*). Fica salva no arquivo `.env.local`.
- **Authtoken do ngrok:** o GalviTracks abre a página [dashboard.ngrok.com](https://dashboard.ngrok.com/get-started/your-authtoken); copie o token e cole na janela (botão direito ou Ctrl+V). Fica salvo na configuração do ngrok desse PC.

As senhas aparecem como `*` enquanto você digita. Se apertar Enter sem digitar, o GalviTracks abre só o painel, sem o túnel: as posições dos celulares não chegam, e ele pergunta de novo na próxima vez. Para trocar a senha dos celulares depois, edite ou apague o `.env.local`; para trocar o authtoken, rode `tools\ngrok.exe config add-authtoken NOVO_TOKEN`.

Para atualizar o código depois, rode `git pull` na pasta `GalviTracks`. O banco local não é afetado: ele não vai para o GitHub.

## Estrutura do repositório

```
GalviTracks/
├── radar_tracker/            # aplicação (pacote Python)
│   ├── __init__.py           # create_app()
│   ├── api.py                # endpoints REST + OwnTracks + Excel + bloqueio do acesso externo
│   ├── auth.py               # login, perfis e usuários
│   ├── config.py             # configuração via .env e .env.local
│   ├── db.py                 # SQLite: esquema, migrações, consultas
│   ├── frota.py              # estado dos motoboys + filtro de GPS
│   ├── stream.py             # Server-Sent Events
│   ├── alertas.py            # sem sinal, parado, bateria baixa
│   ├── geo.py                # haversine, velocidade, vizinho mais próximo
│   ├── roteamento.py         # OSRM + fallback offline + Nominatim
│   ├── templates/            # painel e login
│   └── static/               # CSS (design system) e módulos JS do painel (js/main.js)
├── config/motoboys.json
├── scripts/
│   ├── simular_motoboy.py    # simulador do OwnTracks
│   ├── criar_usuario.py      # cria usuários e redefine senhas pelo terminal
│   ├── seed_demo.py          # clientes fictícios
│   ├── windows/launcher/     # código-fonte e compilação do GalviTracks.exe
│   └── docs/                 # gerador do cronograma (.docx/.md)
├── tests/                    # suíte pytest
├── docs/                     # documentação, cronograma e imagens
├── GalviTracks.exe           # Windows: um clique instala, abre o túnel, o servidor e o painel
├── instalar.sh · iniciar.sh  # Linux/macOS
├── run.py                    # ponto de entrada
└── .github/workflows/testes.yml
```

## Configuração

Todas as opções ficam no arquivo `.env` (modelo em [`.env.example`](.env.example)): nome e coordenadas da loja, cidade de busca, servidor OSRM, fator de atraso, token do OwnTracks, limites do filtro de GPS e opções do login (`SECRET_KEY`, `SESSAO_DIAS`, `COOKIE_SEGURO`, `ACESSO_PAINEL_INTERNET`). Senhas ficam no `.env.local`, que não vai para o Git. Os motoboys ficam em `config/motoboys.json` (nome, cor e Tracker ID do OwnTracks).

O `.env`, o `config/motoboys.json` e o `tools/ngrok.exe` são versionados. O banco (`data/radar.db`) **não**: o oficial fica no servidor da nuvem (veja [Em produção](#em-produção)).

## Testes

```bash
pip install -r requirements-dev.txt
pytest --cov=radar_tracker          # backend: 161 testes, cobertura ~95%

npm install
npm test                            # frontend: 56 testes dos módulos do painel (jsdom)
npm run cobertura                   # cobertura do frontend (c8), relatório em cobertura-frontend/
```

A suíte do backend cobre as funções geográficas, o filtro de GPS, o ciclo de entrega, todos os endpoints, o OwnTracks, o tempo real, os alertas, o login, o bloqueio do acesso pela internet e a exportação Excel. A rede fica bloqueada durante os testes, o que também valida o modo offline. Os testes do frontend (`tests/frontend/`) simulam a página com o jsdom e cobrem a comunicação com a API, o tempo real (SSE com volta ao polling), a busca de clientes e endereços, diálogos e formulários, o resumo do dia, a gestão de usuários e a proteção contra XSS. `python scripts/verificar_stream.py` faz o ensaio de tempo real com o servidor Waitress de verdade.

## Desenvolvimento

O projeto foi construído em entregas semanais, de agosto a dezembro de 2026, a partir de um protótipo usado no balcão da loja em janeiro. Requisitos, arquitetura, GPS, rotas, alertas, tempo real, painel novo, instalador, segurança e login vieram nessa ordem; o caminho está em [docs/desenvolvimento.md](docs/desenvolvimento.md), o cronograma em [docs/cronograma.md](docs/cronograma.md) e as mudanças por versão no [CHANGELOG](CHANGELOG.md).

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| [docs/instalacao.md](docs/instalacao.md) | Instalação, ngrok, OwnTracks, simulador, solução de problemas |
| [docs/nuvem.md](docs/nuvem.md) | Servidor na nuvem (Oracle Cloud): Docker, HTTPS, domínio, backup e celulares |
| [docs/requisitos.md](docs/requisitos.md) | Atores, requisitos funcionais e não funcionais, regras de negócio |
| [docs/arquitetura.md](docs/arquitetura.md) | Componentes, camadas, fluxos, algoritmo de rotas, decisões |
| [docs/api.md](docs/api.md) | Referência de todos os endpoints |
| [docs/banco-de-dados.md](docs/banco-de-dados.md) | Modelo ER, sessão da frota, backup |
| [docs/desenvolvimento.md](docs/desenvolvimento.md) | Histórico do desenvolvimento, do protótipo à versão atual |
| [docs/cronograma.md](docs/cronograma.md) | Cronograma de entregas ([versão Word](docs/Cronograma_Entregas.docx)) |
| [CHANGELOG.md](CHANGELOG.md) | Mudanças por versão |

## Autor

**André Gustavo Specht**
Engenharia de Software, Centro Universitário Católica de Santa Catarina (Jaraguá do Sul/SC)
Proprietário da Galvitech Ltda
