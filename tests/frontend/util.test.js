/* Utilitários do painel: segurança contra XSS, formatação de tempo e cálculos de mapa. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  $, agoraS, corSegura, dataISO, debounce, digitando, duracaoDesde, el, esc, gravarPref, haversineM,
  iniciais, lerPref, limitar, normalizar, primeiroNome, rumo, tempoDesde,
} from '../../radar_tracker/static/js/util.js';
import { icone, iconeEl } from '../../radar_tracker/static/js/icones.js';

test('esc escapa HTML (proteção contra XSS ao montar texto)', () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(esc("O'Neil & Cia"), 'O&#39;Neil &amp; Cia');
  assert.equal(esc(null), '');
});

test('el insere textos como texto, nunca como HTML', () => {
  const e = el('p', { className: 'x' }, '<b>nome</b>');
  assert.equal(e.querySelector('b'), null);
  assert.equal(e.textContent, '<b>nome</b>');
});

test('el aplica atributos, eventos, dataset, estilo e ignora filhos vazios', () => {
  let cliques = 0;
  const e = el('button', {
    className: 'btn', onclick: () => { cliques += 1; }, dataset: { id: '7' }, style: { color: 'red' },
    disabled: true, title: 'Salvar', 'aria-label': undefined, hidden: false,
  }, 'Ok', null, false, '', 3, [el('span', {}, 'a')], { icone: 'ok' });
  e.dispatchEvent(new window.Event('click'));
  assert.equal(cliques, 1);
  assert.equal(e.dataset.id, '7');
  assert.equal(e.style.getPropertyValue('color'), 'red');
  assert.equal(e.getAttribute('disabled'), '');
  assert.equal(e.getAttribute('title'), 'Salvar');
  assert.equal(e.hasAttribute('aria-label'), false);
  assert.equal(e.hasAttribute('hidden'), false);
  assert.equal(e.textContent, 'Ok3a');
  assert.ok(e.querySelector('svg.ic'));
});

test('$ encontra elementos na página', () => {
  assert.equal($('#toasts').id, 'toasts');
});

test('corSegura só aceita #rgb e #rrggbb (cor vinda do servidor)', () => {
  assert.equal(corSegura('#401F71'), '#401F71');
  assert.equal(corSegura('#abc'), '#abc');
  assert.equal(corSegura('red;background:url(x)'), '#64748b');
  assert.equal(corSegura(undefined, '#000000'), '#000000');
});

test('normalizar ignora acentos e maiúsculas (busca de clientes)', () => {
  assert.equal(normalizar('  Mecânica JARAGUÁ '), 'mecanica jaragua');
  assert.equal(normalizar(null), '');
});

test('nomes: primeiro nome e iniciais do avatar', () => {
  assert.equal(primeiroNome('Guilherme da Silva'), 'Guilherme');
  assert.equal(primeiroNome(''), '?');
  assert.equal(iniciais('André Gustavo Specht'), 'AS');
  assert.equal(iniciais('rafael'), 'R');
  assert.equal(iniciais('   '), '?');
});

test('limitar mantém o valor dentro da faixa', () => {
  assert.equal(limitar(5, 0, 3), 3);
  assert.equal(limitar(-1, 0, 3), 0);
  assert.equal(limitar(2, 0, 3), 2);
});

test('haversineM e rumo: distância e direção entre dois pontos', () => {
  const metros = haversineM(-26.5, -49.1, -26.5, -49.09);
  assert.ok(metros > 990 && metros < 1000, `distância ${metros}`);
  assert.equal(haversineM(-26.5, -49.1, -26.5, -49.1), 0);
  assert.equal(Math.round(rumo(-26.5, -49.1, -26.4, -49.1)), 0);    // norte
  assert.equal(Math.round(rumo(-26.5, -49.1, -26.5, -49.0)), 90);   // leste
  assert.equal(Math.round(rumo(-26.5, -49.1, -26.6, -49.1)), 180);  // sul
});

test('tempoDesde descreve há quanto tempo chegou a última posição', () => {
  const agora = agoraS();
  assert.equal(tempoDesde(null), null);
  assert.equal(tempoDesde(agora - 10), 'agora');
  assert.equal(tempoDesde(agora - 5 * 60), 'há 5 min');
  assert.equal(tempoDesde(agora - 2 * 3600), 'há 2 h');
  assert.equal(tempoDesde(agora - (3600 + 15 * 60)), 'há 1 h 15 min');
  assert.equal(tempoDesde(agora - 3 * 86400), 'há 3 d');
  assert.equal(tempoDesde(agora + 100), 'agora'); // relógio do celular adiantado
});

test('duracaoDesde calcula há quanto tempo o motoboy saiu (HH:MM)', () => {
  const d = new Date(Date.now() - 90 * 60000);
  const saida = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  assert.equal(duracaoDesde(saida), '1 h 30 min');
  const recente = new Date(Date.now() - 5 * 60000);
  assert.equal(duracaoDesde(`${recente.getHours()}:${String(recente.getMinutes()).padStart(2, '0')}`), '5 min');
  assert.equal(duracaoDesde('ontem'), null);
  assert.equal(duracaoDesde(undefined), null);
});

test('dataISO formata a data como AAAA-MM-DD', () => {
  assert.equal(dataISO(new Date(2026, 11, 4)), '2026-12-04');
});

test('preferências ficam no localStorage com prefixo radar.', () => {
  assert.equal(lerPref('tema', 'claro'), 'claro');
  gravarPref('tema', 'escuro');
  assert.equal(localStorage.getItem('radar.tema'), 'escuro');
  assert.equal(lerPref('tema'), 'escuro');
});

test('digitando reconhece campos de texto (atalhos de teclado não disparam)', () => {
  assert.equal(digitando(document.createElement('input')), true);
  assert.equal(digitando(document.createElement('textarea')), true);
  assert.equal(digitando(document.createElement('div')), false);
});

test('debounce executa só a última chamada', async () => {
  const chamadas = [];
  const f = debounce((v) => chamadas.push(v), 20);
  f(1); f(2); f(3);
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(chamadas, [3]);
});

test('ícones: SVG conhecido, seta do marcador e ícone padrão para nome desconhecido', () => {
  assert.match(icone('busca', 'grande'), /class="ic grande"/);
  assert.match(icone('seta'), /fill="currentColor"/);
  assert.equal(icone('nao-existe'), icone('info'));
  assert.equal(iconeEl('ok').tagName.toLowerCase(), 'svg');
});
