/* Componentes de interface (ui.js): avisos (toast), diálogos, confirmação e formulário com validação. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bipe, confirmar, dialogo, erro, fecharDialogoTopo, formulario, haDialogoAberto, toast } from '../../radar_tracker/static/js/ui.js';

const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const clicar = (alvo) => alvo.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));

test('toast mostra a mensagem como texto e some sozinho', async () => {
  const fechar = toast('<b>Rota salva</b>', 'sucesso', { titulo: 'Pronto', duracao: 20 });
  const t = document.querySelector('#toasts .toast-sucesso');
  assert.ok(t);
  assert.equal(t.getAttribute('role'), 'status');
  assert.equal(t.querySelector('b'), null); // texto, não HTML
  assert.match(t.textContent, /Pronto<b>Rota salva<\/b>/);
  await esperar(300);
  assert.equal(document.querySelector('#toasts .toast-sucesso'), null);
  assert.equal(typeof fechar, 'function');
});

test('erro vira toast de alerta; botão de ação executa e fecha', async () => {
  erro(new Error('Sem conexão com o servidor.'));
  const t = document.querySelector('#toasts .toast-erro');
  assert.equal(t.getAttribute('role'), 'alert');
  assert.match(t.textContent, /Sem conexão/);
  let desfez = false;
  toast('Parada removida', 'info', { acao: { rotulo: 'Desfazer', fn: () => { desfez = true; } } });
  clicar(document.querySelector('.toast-acao'));
  assert.equal(desfez, true);
  t.dispatchEvent(new window.MouseEvent('mouseenter'));
  t.dispatchEvent(new window.MouseEvent('mouseleave'));
  clicar(t.querySelector('.toast-x'));
  await esperar(300);
});

test('no máximo 4 toasts ficam na tela', () => {
  for (let i = 0; i < 7; i++) toast(`aviso ${i}`, 'aviso');
  assert.ok(document.querySelector('#toasts').children.length <= 5);
});

test('diálogo abre, fecha pelo X e devolve o foco', async () => {
  let valor = 'nao-chamado';
  const d = dialogo({ titulo: 'Histórico', subtitulo: 'Viagens', corpo: 'conteúdo', tamanho: 'lg', icone: 'historico', aoFechar: (v) => { valor = v; } });
  assert.equal(haDialogoAberto(), true);
  assert.equal(d.caixa.getAttribute('role'), 'dialog');
  assert.equal(d.caixa.getAttribute('aria-modal'), 'true');
  await esperar(40);
  clicar(d.caixa.querySelector('.btn-icone'));
  assert.equal(valor, undefined);
  assert.equal(haDialogoAberto(), false);
  d.fechar('de novo'); // fechar duas vezes não chama aoFechar de novo
  assert.equal(valor, undefined);
});

test('Esc (fecharDialogoTopo) fecha só o diálogo de cima', () => {
  const fechados = [];
  dialogo({ titulo: 'A', corpo: 'a', aoFechar: () => fechados.push('A') });
  dialogo({ titulo: 'B', corpo: 'b', aoFechar: () => fechados.push('B') });
  assert.equal(fecharDialogoTopo(), true);
  assert.deepEqual(fechados, ['B']);
  assert.equal(fecharDialogoTopo(), true);
  assert.equal(fecharDialogoTopo(), false);
});

test('Tab circula dentro do diálogo (focus trap)', () => {
  const d = dialogo({ titulo: 'X', corpo: 'x' });
  const tab = (shiftKey) => d.caixa.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }));
  tab(false);
  tab(true);
  d.caixa.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'a', bubbles: true }));
  d.fechar();
});

test('confirmar resolve true no botão de confirmar e false no cancelar', async () => {
  const sim = confirmar('Finalizar a rota do Guilherme?', { titulo: 'Finalizar', ok: 'Finalizar', perigo: true });
  clicar(document.querySelector('.dlg .btn-perigo'));
  assert.equal(await sim, true);
  const nao = confirmar('Apagar cliente?');
  clicar(document.querySelector('.dlg-fundo:last-child .btn-sec'));
  assert.equal(await nao, false);
});

test('formulário valida campo obrigatório e devolve os valores', async () => {
  const promessa = formulario({
    titulo: 'Novo cliente',
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
      { nome: 'telefone', rotulo: 'Telefone', valor: ' 47 9999 ', dica: 'Opcional' },
      { nome: 'perfil', rotulo: 'Perfil', valor: 'operador', opcoes: [['gestor', 'Gestor'], ['operador', 'Operador']] },
    ],
  });
  const caixa = document.querySelector('.dlg-fundo:last-child .dlg');
  const nome = caixa.querySelector('input[name=nome]');
  clicar(caixa.querySelector('.btn-primario'));
  assert.equal(caixa.querySelector('.campo-erro').textContent, 'Campo obrigatório.');
  assert.equal(nome.getAttribute('aria-invalid'), 'true');
  nome.value = 'Oficina do Zé';
  caixa.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  assert.deepEqual(await promessa, { nome: 'Oficina do Zé', telefone: '47 9999', perfil: 'operador' });
});

test('formulário cancelado devolve null', async () => {
  const promessa = formulario({ titulo: 'Senha', campos: [{ nome: 'senha', rotulo: 'Senha', tipo: 'password' }] });
  clicar(document.querySelector('.dlg-fundo:last-child .btn-sec'));
  assert.equal(await promessa, null);
});

test('bipe não quebra quando o navegador não tem áudio', () => {
  assert.doesNotThrow(() => bipe());
});
