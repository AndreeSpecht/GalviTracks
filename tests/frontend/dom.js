/*
 * Ambiente de navegador para os testes do painel: o jsdom simula a página (document, window,
 * localStorage) e as partes que ele não tem (matchMedia, requestAnimationFrame) recebem versões simples.
 * Carregado antes de cada arquivo de teste (node --import), para os módulos do painel acharem o DOM.
 */
import { JSDOM, VirtualConsole } from 'jsdom';

// Esconde os avisos "Not implemented" do jsdom (ex.: navegação para /login), que não são falhas.
const virtualConsole = new VirtualConsole().sendTo(console, { omitJSDOMErrors: true });

const dom = new JSDOM(`<!doctype html><html><body>
  <div id="toasts"></div>
  <ul id="resumo"></ul>
</body></html>`, { url: 'http://127.0.0.1:5000/', pretendToBeVisual: true, virtualConsole });

const { window } = dom;
window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
window.matchMedia = (consulta) => ({
  matches: false, media: consulta, addEventListener() {}, removeEventListener() {},
});

for (const nome of ['window', 'document', 'Node', 'HTMLElement', 'Event', 'KeyboardEvent', 'MouseEvent',
  'localStorage', 'requestAnimationFrame', 'cancelAnimationFrame', 'location']) {
  Object.defineProperty(globalThis, nome, { value: nome === 'window' ? window : window[nome], configurable: true, writable: true });
}
