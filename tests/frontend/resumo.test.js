/* Cartões de resumo do topo (resumo.js): contadores da frota e entregas do dia. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../../radar_tracker/static/js/estado.js';
import { buscarResumo, renderResumo } from '../../radar_tracker/static/js/resumo.js';

const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

const valor = (chave) => document.querySelector(`#resumo [data-chave="${chave}"]`);

test('conta em rota, disponíveis e com alerta a partir do estado da frota', async () => {
  globalThis.fetch = async (url) => ({ status: 200, ok: true, json: async () => (url === '/api/resumo' ? { entregas_hoje: 12, km_hoje: 48.27 } : null) });
  app.backendNovo = true;
  app.estado = {
    0: { status: 'EM_ROTA', alertas: [] },
    1: { status: 'EM_ROTA', alertas: [{ nivel: 'aviso' }] },
    2: { status: 'LIVRE' },
  };
  await buscarResumo();
  assert.equal(valor('em_rota').querySelector('.r-valor').textContent, '2');
  assert.equal(valor('livres').querySelector('.r-valor').textContent, '1');
  assert.equal(valor('com_alerta').querySelector('.r-valor').textContent, '1');
  assert.equal(valor('com_alerta').classList.contains('ativo'), true);
  assert.equal(valor('entregas_hoje').querySelector('.r-valor').textContent, '12');
  assert.equal(valor('km_hoje').querySelector('.r-valor').textContent, '48,3');
});

test('servidor antigo: conta as entregas de hoje pelo histórico', async () => {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(url); return { status: 200, ok: true, json: async () => [{}, {}, {}] }; };
  app.backendNovo = false;
  await buscarResumo();
  assert.match(urls[0], /^\/api\/get_historico\?inicio=\d{4}-\d{2}-\d{2}&fim=\d{4}-\d{2}-\d{2}$/);
  assert.equal(valor('entregas_hoje').querySelector('.r-valor').textContent, '3');
});

test('sem conexão mantém o último valor', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await buscarResumo();
  assert.equal(valor('entregas_hoje').querySelector('.r-valor').textContent, '3');
  app.estado = {};
  renderResumo();
  assert.equal(valor('com_alerta').classList.contains('ativo'), false);
});
