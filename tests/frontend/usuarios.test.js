/* Menu do usuário e gestão de usuários (usuarios.js): o gestor cria, troca senha e remove acessos. */
import { test, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';

// O painel recebe o usuário logado do servidor em window.RADAR (templates/index.html).
window.RADAR = { empresa: 'Radar Auto Peças', usuario: { id: 1, nome: 'André Specht', usuario: 'andre', perfil: 'gestor' } };
document.body.insertAdjacentHTML('beforeend', `
  <nav id="nav"></nav>
  <button id="btn-usuario" aria-expanded="false"><span id="nav-avatar"></span><span id="nav-usuario-seta"></span></button>`);
const { abrirUsuarios, fecharMenu, menuAberto, montarUsuario } = await import('../../radar_tracker/static/js/usuarios.js');

const fetchOriginal = globalThis.fetch;
let chamadas;
let usuarios;

function servidor({ recusar = false } = {}) {
  chamadas = [];
  globalThis.fetch = async (url, opcoes = {}) => {
    chamadas.push({ url, metodo: opcoes.method || 'GET', corpo: opcoes.body ? JSON.parse(opcoes.body) : null });
    const dados = url === '/api/usuarios' && !opcoes.method ? usuarios : { ok: recusar ? 0 : 1 };
    return { status: 200, ok: true, json: async () => dados };
  };
}

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  document.querySelectorAll('.dlg-fundo').forEach((d) => d.remove());
});

const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const clicar = (alvo) => alvo.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const topo = () => [...document.querySelectorAll('.dlg-fundo')].at(-1);
function preencher(valores) {
  const caixa = topo();
  for (const [nome, valor] of Object.entries(valores)) caixa.querySelector(`[name=${nome}]`).value = valor;
  clicar(caixa.querySelector('.dlg-rodape .btn-primario'));
}

before(() => montarUsuario());

test('menu do usuário: iniciais, abre e fecha (clique fora e Esc)', () => {
  assert.equal(document.querySelector('#nav-avatar').textContent, 'AS');
  const botao = document.querySelector('#btn-usuario');
  clicar(botao);
  assert.equal(menuAberto(), true);
  assert.equal(botao.getAttribute('aria-expanded'), 'true');
  const itens = [...document.querySelectorAll('.menu-item')].map((b) => b.textContent);
  assert.deepEqual(itens, ['Usuários', 'Trocar minha senha', 'Sair']); // gestor vê "Usuários"
  const menu = document.querySelector('.menu-usuario');
  menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
  menu.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(menuAberto(), false);
  clicar(botao);
  clicar(document.body); // clique fora fecha
  assert.equal(menuAberto(), false);
  fecharMenu();
});

test('trocar a própria senha: senhas diferentes são recusadas; iguais vão para a API', async () => {
  servidor();
  clicar(document.querySelector('#btn-usuario'));
  clicar([...document.querySelectorAll('.menu-item')].find((b) => b.textContent === 'Trocar minha senha'));
  preencher({ senha: 'nova-senha-1', confirmacao: 'outra' });
  await esperar();
  assert.equal(chamadas.length, 0);
  assert.match(document.querySelector('#toasts').textContent, /não conferem/);

  clicar(document.querySelector('#btn-usuario'));
  clicar([...document.querySelectorAll('.menu-item')].find((b) => b.textContent === 'Trocar minha senha'));
  preencher({ senha: 'nova-senha-1', confirmacao: 'nova-senha-1' });
  await esperar();
  assert.deepEqual(chamadas[0], { url: '/api/usuarios/1/senha', metodo: 'POST', corpo: { senha: 'nova-senha-1' } });
});

test('gestão de usuários: lista, cria e remove acesso', async () => {
  usuarios = [
    { id: 1, nome: 'André Specht', usuario: 'andre', perfil: 'gestor' },
    { id: 2, nome: 'Maria Souza', usuario: 'maria', perfil: 'operador' },
  ];
  servidor();
  abrirUsuarios();
  await esperar();
  const linhas = [...topo().querySelectorAll('tbody tr')];
  assert.equal(linhas.length, 2);
  assert.match(linhas[0].textContent, /\(você\)/);
  assert.equal(linhas[0].querySelector('.perigo'), null); // não dá para remover a si mesmo
  assert.match(linhas[1].textContent, /Operador/);

  clicar(topo().querySelector('.dlg-rodape .btn-primario')); // Novo usuário
  preencher({ nome: 'João Lima', usuario: 'joao', senha: 'senha-forte', perfil: 'operador' });
  await esperar();
  const criar = chamadas.find((c) => c.metodo === 'POST');
  assert.deepEqual(criar, { url: '/api/usuarios', metodo: 'POST', corpo: { nome: 'João Lima', usuario: 'joao', senha: 'senha-forte', perfil: 'operador' } });

  clicar(linhas[1].querySelector('.perigo'));
  clicar(topo().querySelector('.btn-perigo')); // confirma "Remover"
  await esperar();
  assert.ok(chamadas.some((c) => c.url === '/api/usuarios/2/remover'));

  clicar(linhas[1].querySelector('[aria-label^="Definir senha"]'));
  preencher({ senha: 'abc12345', confirmacao: 'abc12345' });
  await esperar();
  assert.ok(chamadas.some((c) => c.url === '/api/usuarios/2/senha'));
});

test('servidor recusa a criação: mostra erro', async () => {
  usuarios = [];
  servidor({ recusar: true });
  abrirUsuarios();
  await esperar();
  clicar(topo().querySelector('.dlg-rodape .btn-primario'));
  preencher({ nome: 'X', usuario: 'x', senha: '123456' });
  await esperar();
  assert.match(document.querySelector('#toasts').textContent, /recusou/);
});

test('sair chama /logout e volta para o login', async () => {
  servidor();
  clicar(document.querySelector('#btn-usuario'));
  clicar([...document.querySelectorAll('.menu-item')].find((b) => b.textContent === 'Sair'));
  await esperar();
  assert.deepEqual(chamadas[0], { url: '/logout', metodo: 'POST', corpo: {} });
});
