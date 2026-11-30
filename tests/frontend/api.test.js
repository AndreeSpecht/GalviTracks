/* Comunicação do painel com o servidor (api.js): erros amigáveis, sessão expirada e ações recusadas. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ErroApi, acao, get, post } from '../../radar_tracker/static/js/api.js';

const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

function responder(status, corpo, { semJson = false } = {}) {
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => { if (semJson) throw new SyntaxError('sem JSON'); return corpo; },
    };
  };
  return chamadas;
}

test('get devolve o JSON da resposta', async () => {
  const chamadas = responder(200, { status: 'ok' });
  assert.deepEqual(await get('/api/health'), { status: 'ok' });
  assert.equal(chamadas[0].url, '/api/health');
});

test('post envia JSON com o cabeçalho certo', async () => {
  const chamadas = responder(200, { ok: 1 });
  await post('/api/start', { id: 0, nota: '123' });
  const { opcoes } = chamadas[0];
  assert.equal(opcoes.method, 'POST');
  assert.equal(opcoes.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(opcoes.body), { id: 0, nota: '123' });
});

test('erro do servidor vira ErroApi com a mensagem enviada pelo backend', async () => {
  responder(400, { ok: 0, erro: "Campo 'nome' não pode ser vazio." });
  await assert.rejects(post('/api/save_cli', {}), (e) => e instanceof ErroApi && e.message === "Campo 'nome' não pode ser vazio.");
});

test('erro sem JSON mostra o código HTTP', async () => {
  responder(502, null, { semJson: true });
  await assert.rejects(get('/api/estado'), { message: 'Erro 502 no servidor.' });
});

test('sem rede: mensagem de servidor fora do ar', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(get('/api/estado'), { message: 'Sem conexão com o servidor.' });
});

test('sessão expirada (401 com login) pede para entrar de novo', async () => {
  responder(401, { login: true });
  await assert.rejects(get('/api/estado'), { message: 'Sua sessão expirou. Entre novamente.' });
});

test('acao: ok = 0 vira erro com a mensagem de recusa; ok = 1 passa', async () => {
  responder(200, { ok: 0 });
  await assert.rejects(acao('/api/start', { id: 0 }, 'Informe o nº da nota.'), { message: 'Informe o nº da nota.' });
  await assert.rejects(acao('/api/start', { id: 0 }), { message: 'O servidor recusou a operação.' });
  responder(200, { ok: 1 });
  assert.deepEqual(await acao('/api/end', { id: 0 }), { ok: 1 });
});
