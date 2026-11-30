/* Campo de busca da rota (busca.js): clientes cadastrados primeiro, depois endereços do Nominatim. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../../radar_tracker/static/js/estado.js';
import { criarBusca } from '../../radar_tracker/static/js/busca.js';

const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; document.body.querySelectorAll('.busca').forEach((b) => b.remove()); });

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const tecla = (input, key) => input.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

function montar() {
  app.clientes = [
    { id: 1, nome: 'Mecânica Ferrari', cor: '#e74c3c', telefone: '47 3370-0000' },
    { id: 2, nome: 'KN Mecanica', cor: 'vermelho' },
    { id: 3, nome: 'Auto Peças Gaúcho' },
  ];
  const escolhidos = [];
  const busca = criarBusca({ placeholder: 'Adicionar parada', aoEscolher: (v) => escolhidos.push(v) });
  document.body.append(busca.raiz);
  const input = busca.raiz.querySelector('input');
  const digitar = (texto) => { input.value = texto; input.dispatchEvent(new window.Event('input')); };
  const lista = busca.raiz.querySelector('.busca-lista');
  return { busca, input, digitar, lista, escolhidos };
}

test('encontra clientes sem diferenciar acento e maiúscula, e escolhe com Enter', () => {
  globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => [] });
  const { input, digitar, lista, escolhidos } = montar();
  digitar('MECANICA');
  assert.equal(lista.hidden, false);
  const nomes = [...lista.querySelectorAll('.busca-item strong')].map((s) => s.textContent);
  assert.deepEqual(nomes, ['Mecânica Ferrari', 'KN Mecanica']);
  assert.equal(lista.querySelector('.busca-cor').style.background, 'rgb(231, 76, 60)');
  tecla(input, 'Enter');
  assert.equal(escolhidos[0].tipo, 'cliente');
  assert.equal(escolhidos[0].cliente.id, 1);
  assert.equal(input.value, '');
  assert.equal(lista.hidden, true);
});

test('setas navegam entre as opções e Esc fecha a lista', () => {
  globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => [] });
  const { input, digitar, lista, escolhidos } = montar();
  digitar('mec');
  tecla(input, 'ArrowDown');
  tecla(input, 'ArrowDown');
  assert.equal(lista.querySelector('.ativo strong').textContent, 'KN Mecanica');
  tecla(input, 'ArrowUp');
  assert.equal(lista.querySelector('.ativo strong').textContent, 'Mecânica Ferrari');
  lista.querySelector('.busca-item').dispatchEvent(new window.MouseEvent('mousemove'));
  tecla(input, 'Escape');
  assert.equal(lista.hidden, true);
  tecla(input, 'Escape'); // segunda vez limpa o texto
  assert.equal(input.value, '');
  digitar('mec');
  lista.querySelectorAll('.busca-item')[1].dispatchEvent(new window.MouseEvent('mousedown', { cancelable: true }));
  assert.equal(escolhidos[0].cliente.nome, 'KN Mecanica');
});

test('menos de 3 letras sem cliente: pede mais letras', () => {
  const { digitar, lista } = montar();
  digitar('zz');
  assert.match(lista.textContent, /ao menos 3 letras/);
  digitar('');
  assert.equal(lista.hidden, true);
});

test('busca endereços no servidor depois de parar de digitar e permite escolher um', async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return {
      status: 200,
      ok: true,
      json: async () => [
        { display_name: 'Rua Walter Marquardt, Barra do Rio Molha, Jaraguá do Sul, SC', lat: '-26.49', lon: '-49.08' },
        { display_name: 'sem coordenada' },
      ],
    };
  };
  const { busca, input, digitar, lista, escolhidos } = montar();
  input.focus();
  digitar('Walter Marquardt');
  assert.match(lista.textContent, /Nada encontrado|Procurando/);
  await esperar(450);
  assert.equal(urls[0], '/api/buscar?q=Walter%20Marquardt');
  const item = lista.querySelector('.busca-item');
  assert.equal(item.querySelector('strong').textContent, 'Rua Walter Marquardt');
  assert.equal(item.querySelector('small').textContent, 'Barra do Rio Molha, Jaraguá do Sul, SC');
  tecla(input, 'ArrowDown');
  tecla(input, 'Enter');
  assert.deepEqual(escolhidos[0], {
    tipo: 'endereco', nome: 'Rua Walter Marquardt', descricao: 'Barra do Rio Molha, Jaraguá do Sul, SC', lat: -26.49, lon: -49.08,
  });
  busca.desabilitar(true);
  assert.equal(input.disabled, true);
  busca.focar();
  busca.limpar();
});

test('endereço não encontrado ou servidor fora do ar: lista mostra "nada encontrado"', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  const { input, digitar, lista } = montar();
  input.focus();
  digitar('xyzxyz');
  await esperar(450);
  assert.match(lista.textContent, /Nada encontrado/);
  tecla(input, 'Enter'); // sem opção: tenta buscar de novo
  input.dispatchEvent(new window.Event('blur'));
  input.dispatchEvent(new window.Event('focus'));
  await esperar(150);
});
