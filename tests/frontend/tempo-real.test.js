/*
 * Tempo real do painel (tempo-real.js): começa por polling de /api/estado, passa para o stream SSE
 * quando o servidor suporta, e volta ao polling se o stream cair.
 * Os relógios (setTimeout) são simulados com mock.timers para não esperar de verdade.
 */
import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, on } from '../../radar_tracker/static/js/estado.js';
import { iniciarTempoReal } from '../../radar_tracker/static/js/tempo-real.js';

class EventSourceFalso {
  static ultimo = null;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.ouvintes = {};
    this.fechado = false;
    EventSourceFalso.ultimo = this;
  }
  addEventListener(tipo, fn) { this.ouvintes[tipo] = fn; }
  close() { this.fechado = true; this.readyState = 2; }
  // simula o servidor mandando "event: estado"
  enviar(dados) { this.readyState = 1; this.ouvintes.estado({ data: typeof dados === 'string' ? dados : JSON.stringify(dados) }); }
}

let respostas;
let consultas;
const fetchOriginal = globalThis.fetch;

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  consultas = 0;
  respostas = [];
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/estado');
    consultas += 1;
    const r = respostas.length > 1 ? respostas.shift() : respostas[0];
    if (r instanceof Error) throw r;
    return { status: 200, ok: true, json: async () => r };
  };
  window.EventSource = EventSourceFalso;
  globalThis.EventSource = EventSourceFalso; // o módulo usa "new EventSource" (global)
  EventSourceFalso.ultimo = null;
  app.conexao = 'conectando';
  app.backendNovo = false;
  app.estado = {};
});

afterEach(() => {
  mock.timers.reset();
  globalThis.fetch = fetchOriginal;
});

const esperar = () => new Promise((r) => setImmediate(r));

test('servidor antigo (sem "versao"): fica no polling a cada 2 s', async () => {
  respostas = [{ 0: { nome: 'Guilherme', status: 'LIVRE' } }];
  const estados = [];
  on('estado', (e) => estados.push(e));
  iniciarTempoReal();
  await esperar();
  assert.equal(consultas, 1);
  assert.equal(app.conexao, 'polling');
  assert.equal(app.backendNovo, false);
  assert.equal(EventSourceFalso.ultimo, null);
  assert.equal(app.estado[0].nome, 'Guilherme');
  mock.timers.tick(2000);
  await esperar();
  assert.equal(consultas, 2);
  assert.ok(estados.length >= 2);
});

test('servidor novo: abre o stream SSE e passa a "ao vivo"', async () => {
  respostas = [{ 0: { nome: 'Guilherme', versao: 1 } }];
  iniciarTempoReal();
  await esperar();
  assert.equal(app.backendNovo, true);
  const fonte = EventSourceFalso.ultimo;
  assert.equal(fonte.url, '/api/stream');
  fonte.enviar({ 0: { nome: 'Guilherme', versao: 2, velocidade: 38 } });
  assert.equal(app.conexao, 'ao-vivo');
  assert.equal(app.estado[0].velocidade, 38);
  fonte.enviar('{json quebrado'); // evento malformado é ignorado
  assert.equal(app.estado[0].velocidade, 38);
  mock.timers.tick(2000);         // com o stream aberto não há polling
  await esperar();
  assert.equal(consultas, 1);
});

test('stream cai: volta ao polling e tenta reconectar depois de 5 s', async () => {
  respostas = [{ 0: { nome: 'Guilherme', versao: 1 } }];
  iniciarTempoReal();
  await esperar();
  const fonte = EventSourceFalso.ultimo;
  fonte.enviar({ 0: { nome: 'Guilherme', versao: 2 } });
  fonte.onerror();
  assert.equal(fonte.fechado, true);
  assert.equal(app.conexao, 'polling');
  mock.timers.tick(2000);
  await esperar();
  assert.equal(consultas, 2);
  mock.timers.tick(3000);         // 5 s: nova tentativa de stream
  await esperar();
  assert.notEqual(EventSourceFalso.ultimo, fonte);
});

test('servidor fora do ar: painel mostra "offline"', async () => {
  respostas = [new TypeError('Failed to fetch')];
  iniciarTempoReal();
  await esperar();
  assert.equal(app.conexao, 'offline');
});

test('atualizarAgora consulta na hora quando não há stream; aba oculta consulta a cada 10 s', async () => {
  respostas = [{ 0: { nome: 'Guilherme' } }];
  const tr = iniciarTempoReal();
  await esperar();
  tr.atualizarAgora();
  await esperar();
  assert.equal(consultas, 2);
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  try {
    mock.timers.tick(2000);
    await esperar();
    const antes = consultas;
    mock.timers.tick(2000);       // oculta: o próximo é só em 10 s
    await esperar();
    assert.equal(consultas, antes);
    mock.timers.tick(8000);
    await esperar();
    assert.equal(consultas, antes + 1);
  } finally {
    delete document.hidden;
  }
  let visivel = null;
  on('visibilidade', (v) => { visivel = v; });
  document.dispatchEvent(new window.Event('visibilitychange'));
  await esperar();
  assert.equal(visivel, true);
});
