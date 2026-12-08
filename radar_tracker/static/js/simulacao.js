/* Modo demonstração (escondido): só o gestor abre, com 5 cliques rápidos no logo ou Ctrl+Alt+D. */
import { get, post } from './api.js';
import { dialogo, erro, toast } from './ui.js';
import { $, el } from './util.js';

const CLIQUES = 5;
const JANELA_MS = 2000;

function formatarRestante(s) {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

export async function abrirSimulacao() {
  let status;
  try {
    status = await get('/api/simulacao');
  } catch (e) { erro(e); return; }

  const minutos = el('input', { type: 'number', min: '1', max: '240', value: '120', className: 'inp', name: 'minutos' });
  const corpo = status.ativa
    ? el('p', {}, `Simulação em andamento com ${status.motoboys.join(', ')}. Termina em ${formatarRestante(status.restante_s)}.`)
    : el('div', {},
      el('p', {}, 'Os motoboys livres fazem entregas virtuais pelos clientes cadastrados. Nada é gravado no histórico nem na trilha.'),
      el('form', { className: 'form', onsubmit: (e) => e.preventDefault() }, el('label', { className: 'campo' }, el('span', { className: 'campo-rotulo' }, 'Duração (minutos)'), minutos)));

  const d = dialogo({
    titulo: 'Modo demonstração',
    icone: 'rota',
    corpo,
    rodape: [
      el('button', { className: 'btn-sec', type: 'button', onclick: () => d.fechar() }, 'Fechar'),
      status.ativa
        ? el('button', { className: 'btn-perigo', type: 'button', onclick: () => enviar({ acao: 'parar' }, 'Simulação encerrada.') }, 'Parar simulação')
        : el('button', { className: 'btn-primario', type: 'button', onclick: () => enviar({ acao: 'iniciar', minutos: Number(minutos.value) || 120 }, 'Simulação iniciada.') }, 'Iniciar'),
    ],
  });

  async function enviar(corpoReq, sucesso) {
    try {
      const r = await post('/api/simulacao', corpoReq);
      if (r.ok === 0) { toast(r.erro || 'Não foi possível iniciar.', 'aviso'); return; }
      toast(sucesso, 'sucesso');
      d.fechar();
    } catch (e) { erro(e); }
  }
}

export function montarSimulacao() {
  const eu = window.RADAR && window.RADAR.usuario;
  if (!eu || eu.perfil !== 'gestor') return;
  let cliques = [];
  const logo = $('.nav-logo');
  if (logo) {
    logo.addEventListener('click', () => {
      const agora = Date.now();
      cliques = [...cliques.filter((t) => agora - t < JANELA_MS), agora];
      if (cliques.length >= CLIQUES) { cliques = []; abrirSimulacao(); }
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); abrirSimulacao(); }
  });
}
