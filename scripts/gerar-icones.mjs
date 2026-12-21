// Gera public/js/icones.js a partir do pacote lucide-static (ISC): só os ícones usados, embutidos, sem CDN.
import { readFileSync, writeFileSync } from 'node:fs';

const NOMES = [
  'handshake',
  'chevron-down',
  'plus',
  'search',
  'wallet',
  'user',
  'receipt',
  'camera',
  'calendar',
  'x',
  'check',
  'info',
  'ellipsis',
  'log-out',
  'credit-card',
  'qr-code',
  'clock',
  'star',
  'message-square',
  'map-pin',
  'arrow-left',
  'shield-check',
  'file-text',
  'clipboard-list',
  'refresh-cw',
  'copy',
  'trash-2',
  'image-plus',
  'list-checks',
  'badge-check',
  'hourglass',
  'banknote',
  'arrow-right',
  'circle-alert',
  'repeat',
  'package-check',
];

const interno = (nome) =>
  readFileSync(`node_modules/lucide-static/icons/${nome}.svg`, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

const corpo = NOMES.map((n) => `  '${n}': '${interno(n)}',`).join('\n');
writeFileSync(
  'public/js/icones.js',
  `// Gerado por scripts/gerar-icones.mjs a partir do lucide-static (ISC). Não editar à mão.
const CORPOS = {
${corpo}
};

/** SVG inline de um ícone Lucide; tamanho e traço vêm do CSS (currentColor). */
export const icone = (nome, classe = '') =>
  \`<svg class="ico-svg \${classe}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">\${CORPOS[nome] ?? ''}</svg>\`;

/** Troca <i data-icone="nome"> das páginas estáticas pelo SVG. */
export function hidratarIcones(raiz = document) {
  raiz.querySelectorAll('[data-icone]').forEach((el) => {
    el.innerHTML = icone(el.dataset.icone);
  });
}
`,
);
process.stdout.write(`public/js/icones.js: ${NOMES.length} ícones\n`);
