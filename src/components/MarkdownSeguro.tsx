import React from 'react';

/**
 * Markdown sencillo y SEGURO para las respuestas de Prako (QA M4: se veían "###" y "*" crudos).
 *
 * - Construye elementos de React (nunca innerHTML), así que el texto del modelo no puede inyectar HTML.
 * - Soporta: títulos (#..######), listas con -, *, • o 1., tablas con barras (| a | b |), separadores (---),
 *   **negrita**, *cursiva* / _cursiva_, `código` y enlaces https.
 *   Los enlaces con paréntesis en la URL (p. ej. `javascript:alert(1)`) se consumen completos:
 *   antes quedaba un «)» suelto (QA #19).
 * - Cualquier otra cosa se muestra como texto normal.
 */

type Bloque =
  | { tipo: 'titulo'; nivel: number; texto: string }
  | { tipo: 'lista'; ordenada: boolean; items: string[] }
  | { tipo: 'tabla'; cabecera: string[]; filas: string[][] }
  | { tipo: 'separador' }
  | { tipo: 'parrafo'; lineas: string[] };

const RE_TITULO = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_ITEM = /^\s*(?:[-*•+]|\d{1,3}[.)])\s+(.*)$/;
const RE_ORDENADA = /^\s*\d{1,3}[.)]\s+/;
const RE_SEPARADOR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const RE_FILA_TABLA = /^\s*\|.*\|\s*$/;
const RE_ALINEACION_TABLA = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const celdas = (linea: string): string[] =>
  linea.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

/** Divide el texto en bloques (exportado para pruebas). */
export const bloquesMarkdown = (texto: string): Bloque[] => {
  const lineas = (texto || '').replace(/\r\n?/g, '\n').split('\n');
  const bloques: Bloque[] = [];
  let i = 0;
  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) { i++; continue; }

    const t = l.match(RE_TITULO);
    if (t) { bloques.push({ tipo: 'titulo', nivel: t[1].length, texto: t[2] }); i++; continue; }

    if (RE_SEPARADOR.test(l)) { bloques.push({ tipo: 'separador' }); i++; continue; }

    if (RE_FILA_TABLA.test(l) && i + 1 < lineas.length && RE_ALINEACION_TABLA.test(lineas[i + 1])) {
      const cabecera = celdas(l);
      const filas: string[][] = [];
      i += 2;
      while (i < lineas.length && RE_FILA_TABLA.test(lineas[i])) { filas.push(celdas(lineas[i])); i++; }
      bloques.push({ tipo: 'tabla', cabecera, filas });
      continue;
    }

    if (RE_ITEM.test(l)) {
      const ordenada = RE_ORDENADA.test(l);
      const items: string[] = [];
      while (i < lineas.length && RE_ITEM.test(lineas[i]) && RE_ORDENADA.test(lineas[i]) === ordenada) {
        items.push(lineas[i].match(RE_ITEM)![1]);
        i++;
      }
      bloques.push({ tipo: 'lista', ordenada, items });
      continue;
    }

    const parrafo: string[] = [];
    while (
      i < lineas.length && lineas[i].trim() &&
      !RE_TITULO.test(lineas[i]) && !RE_ITEM.test(lineas[i]) && !RE_FILA_TABLA.test(lineas[i]) && !RE_SEPARADOR.test(lineas[i])
    ) { parrafo.push(lineas[i]); i++; }
    if (parrafo.length === 0) { parrafo.push(l); i++; }
    bloques.push({ tipo: 'parrafo', lineas: parrafo });
  }
  return bloques;
};

const RE_INLINE = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\[[^\]\n]+?\]\((?:[^()\s]|\([^()\s]*\))+\)|\*[^*\s][^*\n]*?\*|_[^_\s][^_\n]*?_)/g;

/** Formato en línea: negrita, cursiva, código y enlaces https. */
export const enLinea = (texto: string, clave = 'i'): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  let ultimo = 0;
  let n = 0;
  for (const m of texto.matchAll(RE_INLINE)) {
    const idx = m.index ?? 0;
    if (idx > ultimo) out.push(texto.slice(ultimo, idx));
    const tok = m[0];
    const k = `${clave}-${n++}`;
    if (tok.startsWith('**') || tok.startsWith('__')) {
      out.push(<strong key={k} className="font-black text-slate-900">{enLinea(tok.slice(2, -2), k)}</strong>);
    } else if (tok.startsWith('`')) {
      out.push(<code key={k} className="px-1 rounded bg-slate-100 text-[0.95em]">{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith('[')) {
      const mm = tok.match(/^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)$/);
      const url = mm?.[2] ?? '';
      if (mm && /^https:\/\//i.test(url)) {
        out.push(<a key={k} href={url} target="_blank" rel="noopener noreferrer" className="underline text-indigo-700">{mm[1]}</a>);
      } else {
        out.push(mm ? mm[1] : tok);
      }
    } else {
      out.push(<em key={k}>{enLinea(tok.slice(1, -1), k)}</em>);
    }
    ultimo = idx + tok.length;
  }
  if (ultimo < texto.length) out.push(texto.slice(ultimo));
  return out;
};

export const MarkdownSeguro: React.FC<{ texto: string }> = ({ texto }) => {
  const bloques = bloquesMarkdown(texto);
  return (
    <div className="space-y-2 break-words" data-testid="markdown-prako">
      {bloques.map((b, i) => {
        const k = `b${i}`;
        switch (b.tipo) {
          case 'titulo':
            return <p key={k} role="heading" aria-level={Math.min(b.nivel + 2, 6)} className={`font-black text-slate-900 ${b.nivel <= 2 ? 'text-[13px]' : 'text-[12px]'}`}>{enLinea(b.texto, k)}</p>;
          case 'separador':
            return <hr key={k} className="border-slate-200" />;
          case 'lista': {
            const Tag = b.ordenada ? 'ol' : 'ul';
            return (
              <Tag key={k} className={`${b.ordenada ? 'list-decimal' : 'list-disc'} pl-4 space-y-0.5`}>
                {b.items.map((it, j) => <li key={j}>{enLinea(it, `${k}-${j}`)}</li>)}
              </Tag>
            );
          }
          case 'tabla':
            return (
              <div key={k} className="overflow-x-auto -mx-1">
                <table className="min-w-full text-[11px] border-collapse">
                  <thead>
                    <tr>{b.cabecera.map((c, j) => <th key={j} className="text-left font-black px-1.5 py-1 border-b border-slate-300 whitespace-nowrap">{enLinea(c, `${k}-h${j}`)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.filas.map((f, r) => (
                      <tr key={r} className="border-b border-slate-100">
                        {f.map((c, j) => <td key={j} className="px-1.5 py-1 whitespace-nowrap">{enLinea(c, `${k}-${r}-${j}`)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={k}>
                {b.lineas.map((l, j) => (
                  <React.Fragment key={j}>{j > 0 && <br />}{enLinea(l, `${k}-${j}`)}</React.Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
};
