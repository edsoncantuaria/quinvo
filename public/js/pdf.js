// Gera um PDF simples de uma página (texto em Helvetica) e baixa pelo navegador.
const escapar = (texto) =>
  [...texto]
    .map((c) => (c.charCodeAt(0) > 255 ? '?' : c))
    .join('')
    .replace(/[\\()]/g, (c) => `\\${c}`);

export function montarPdf(titulo, linhas) {
  const texto = [
    'BT',
    '/F1 20 Tf',
    '26 TL',
    '56 780 Td',
    `(${escapar(titulo)}) Tj T*`,
    '/F1 12 Tf',
    '18 TL',
    ...linhas.map((l) => `(${escapar(l)}) Tj T*`),
    'ET',
  ].join('\n');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes = objetos.map((corpo, i) => {
    const p = pdf.length;
    pdf += `${i + 1} 0 obj\n${corpo}\nendobj\n`;
    return p;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

export function baixarPdf(arquivo, titulo, linhas) {
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([montarPdf(titulo, linhas)], { type: 'application/pdf' })),
    download: arquivo,
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
