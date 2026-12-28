/** Render mínimo y seguro del markdown de los textos legales (títulos, negritas, listas, tablas). */

const escapar = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inline = (s: string): string => {
  let t = escapar(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return t;
};

export const markdownLegalAHtml = (md: string): string => {
  const lineas = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  const flushLista = (items: string[], ordenada: boolean) => {
    if (!items.length) return;
    const tag = ordenada ? 'ol' : 'ul';
    out.push(`<${tag}>${items.map(x => `<li>${inline(x)}</li>`).join('')}</${tag}>`);
    items.length = 0;
  };

  while (i < lineas.length) {
    const linea = lineas[i];
    if (!linea.trim()) { i++; continue; }

    if (linea.startsWith('# ')) {
      out.push(`<h1>${inline(linea.slice(2).trim())}</h1>`);
      i++; continue;
    }
    if (linea.startsWith('## ')) {
      out.push(`<h2>${inline(linea.slice(3).trim())}</h2>`);
      i++; continue;
    }

    if (linea.trim().startsWith('|')) {
      const filas: string[][] = [];
      while (i < lineas.length && lineas[i].trim().startsWith('|')) {
        const raw = lineas[i].trim();
        if (!/^\|?\s*:?-{3,}/.test(raw.replace(/^\|/, ''))) {
          filas.push(raw.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim()));
        }
        i++;
      }
      if (filas.length) {
        const [head, ...body] = filas;
        out.push('<div class="tabla-legal"><table><thead><tr>'
          + head.map(c => `<th>${inline(c)}</th>`).join('')
          + '</tr></thead><tbody>'
          + body.map(f => `<tr>${f.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')
          + '</tbody></table></div>');
      }
      continue;
    }

    if (/^[-*] /.test(linea.trim()) || /^\d+\. /.test(linea.trim())) {
      const ordenada = /^\d+\. /.test(linea.trim());
      const items: string[] = [];
      while (i < lineas.length) {
        const t = lineas[i].trim();
        if (ordenada ? /^\d+\. /.test(t) : /^[-*] /.test(t)) {
          items.push(t.replace(ordenada ? /^\d+\. / : /^[-*] /, ''));
          i++;
        } else break;
      }
      flushLista(items, ordenada);
      continue;
    }

    const paras: string[] = [linea.trim()];
    i++;
    while (i < lineas.length && lineas[i].trim() && !lineas[i].startsWith('#') && !lineas[i].trim().startsWith('|') && !/^[-*] /.test(lineas[i].trim()) && !/^\d+\. /.test(lineas[i].trim())) {
      paras.push(lineas[i].trim());
      i++;
    }
    out.push(`<p>${inline(paras.join(' '))}</p>`);
  }
  return out.join('\n');
};
