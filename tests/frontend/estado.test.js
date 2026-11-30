/* Estado compartilhado do painel (estado.js): eventos entre módulos, online/offline e alertas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDEM_NIVEL, app, carregarClientes, emit, motoSel, nivelMaisGrave, on, online, selecionar, todosAlertas,
} from '../../radar_tracker/static/js/estado.js';
import { agoraS } from '../../radar_tracker/static/js/util.js';

test('on/emit avisam todos os módulos inscritos no evento', () => {
  const recebidos = [];
  on('teste', (d) => recebidos.push(['a', d]));
  on('teste', (d) => recebidos.push(['b', d]));
  emit('teste', 1);
  emit('evento-sem-ouvinte', 2);
  assert.deepEqual(recebidos, [['a', 1], ['b', 1]]);
});

test('selecionar guarda o id como texto e avisa a seleção', () => {
  let avisado = null;
  on('selecao', (id) => { avisado = id; });
  app.estado = { 2: { nome: 'Paulo' } };
  selecionar(2);
  assert.equal(app.sel, '2');
  assert.equal(avisado, '2');
  assert.equal(motoSel().nome, 'Paulo');
});

test('carregarClientes busca /api/clientes e avisa o painel', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => ({ status: 200, ok: true, json: async () => (url === '/api/clientes' ? [{ id: 1, nome: 'Oficina A' }] : null) });
  let avisado = null;
  on('clientes', (lista) => { avisado = lista; });
  try {
    await carregarClientes();
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(app.clientes, [{ id: 1, nome: 'Oficina A' }]);
  assert.equal(avisado, app.clientes);
});

test('online: usa o campo do servidor; senão, 3 min sem posição = sem sinal', () => {
  assert.equal(online({ online: false, recebido_em: agoraS() }), false);
  assert.equal(online({}), null);                                 // nunca se comunicou
  assert.equal(online({ recebido_em: agoraS() - 60 }), true);
  assert.equal(online({ recebido_em: agoraS() - 200 }), false);
});

test('nivelMaisGrave e todosAlertas ordenam crítico > alerta > aviso', () => {
  assert.equal(nivelMaisGrave({ alertas: [{ nivel: 'aviso' }, { nivel: 'critico' }, { nivel: 'alerta' }] }), 'critico');
  assert.equal(nivelMaisGrave({ alertas: [] }), null);
  assert.equal(nivelMaisGrave(null), null);
  app.estado = {
    0: { nome: 'Guilherme', alertas: [{ nivel: 'aviso', tipo: 'bateria' }] },
    1: { nome: 'Rafael', alertas: [{ nivel: 'critico', tipo: 'sem_sinal' }] },
    2: { nome: 'Paulo' },
  };
  assert.deepEqual(todosAlertas().map((a) => [a.mid, a.tipo]), [['1', 'sem_sinal'], ['0', 'bateria']]);
  assert.deepEqual(Object.keys(ORDEM_NIVEL), ['critico', 'alerta', 'aviso']);
});
