import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { errorTelefono } from '../../src/telefono';

const raiz = join(__dirname, '..', '..');
const leer = (...r: string[]) => readFileSync(join(raiz, ...r), 'utf8');
const archivos = (dir: string): string[] => readdirSync(join(raiz, dir)).flatMap(n => {
  const rel = join(dir, n);
  return statSync(join(raiz, rel)).isDirectory() ? archivos(rel) : /\.(tsx?|json|html|js)$/.test(n) ? [rel] : [];
});

describe('el asistente se llama Finn', () => {
  it('ningún texto visible dice Prako', () => {
    const todos = [...archivos('src'), ...archivos('api'), 'server.ts', 'index.html', 'public/manifest.json'];
    const restos: string[] = [];
    for (const f of todos) {
      leer(f).split('\n').forEach((l, i) => {
        // Solo se permiten identificadores internos (abrirPrako, MENSAJE_TIMEOUT_PRAKO, markdown-prako…) y el correo prakos@.
        const sinInternos = l.replace(/[A-Za-z_]Prako|PRAKO(_[A-Z])?|mensajeErrorChatPrako|markdown-prako/g, '').replace(/prakos/gi, '');
        if (/prako/i.test(sinInternos)) restos.push(f + ':' + (i + 1) + ' ' + l.trim());
      });
    }
    expect(restos).toEqual([]);
  });
  it('textos clave en ES y EN, y el prompt del sistema', () => {
    expect(leer('src', 'components', 'RutaFinanciera.tsx')).toContain("'✦ Finn dice' : '✦ Finn says'");
    expect(leer('src', 'navegacion.ts')).toContain("soporteBoton: 'Hablar con Finn'");
    expect(leer('src', 'navegacion.ts')).toContain("etiqueta: { ES: 'Finn', EN: 'Finn' }");
    expect(leer('api', 'gemini', 'chat.ts')).toContain('Eres Finn, el asistente de organización financiera personal de FinDream');
    expect(leer('server.ts')).toContain('Eres Finn, el asistente de organización financiera personal de FinDream');
    expect(leer('src', 'App.tsx')).toContain('Soy **Finn**');
    expect(leer('src', 'App.tsx')).toContain('I am **Finn**');
  });
});

describe('validación del celular (ronda 3)', () => {
  it('rechaza letras', () => {
    expect(errorTelefono('abc', 'CO')).toBeTruthy();
    expect(errorTelefono('321abc4567', 'CO')).toBeTruthy();
    expect(errorTelefono('abc', 'CL')).toBeTruthy();
  });
  it('CO: celular de 10 dígitos que empieza por 3, o fijo de 7', () => {
    expect(errorTelefono('321 456 7890', 'CO')).toBeNull();
    expect(errorTelefono('+57 321 456 7890', 'CO')).toBeNull();
    expect(errorTelefono('4567890', 'CO')).toBeNull();
    expect(errorTelefono('221 456 7890', 'CO')).toBeTruthy();
    expect(errorTelefono('321 456 789', 'CO')).toBeTruthy();
    expect(errorTelefono('', 'CO')).toBeNull();
  });
  it('CL: 9 dígitos que empiezan por 9, con o sin +56', () => {
    expect(errorTelefono('9 1234 5678', 'CL')).toBeNull();
    expect(errorTelefono('+56 9 1234 5678', 'CL')).toBeNull();
    expect(errorTelefono('2 1234 5678', 'CL')).toBeTruthy();
    expect(errorTelefono('91234567', 'CL')).toBeTruthy();
    expect(errorTelefono('', 'CL')).toBeNull();
  });
  it('el mensaje coincide con la regla y hay texto de ayuda', () => {
    expect(errorTelefono('12345', 'CO')).toContain('10 dígitos empezando por 3');
    expect(errorTelefono('12345', 'CO')).toContain('7 dígitos');
    expect(errorTelefono('12345', 'CL')).toContain('empieza por 9');
    const p = leer('src', 'components', 'ProfileModal.tsx');
    expect(p).toContain('Opcional. Solo se guarda en tu perfil.');
    expect(p).toContain('Optional. Only stored in your profile.');
  });
});

describe('Movimientos vacío sin botones duplicados', () => {
  it('el historial vacío muestra solo un texto cuando no hay movimientos', () => {
    const r = leer('src', 'components', 'ResumenPanel.tsx');
    expect(r).toContain('id="historial-vacio-sin-movimientos"');
    expect(r).toContain('transaccionesFiltradasLista.length === 0 && transaccionesPais.length === 0');
  });
});

describe('celular del admin no vuelve atrás', () => {
  it('al guardar el perfil se actualiza la copia que usa el snapshot del país', () => {
    const h = leer('src', 'hooks', 'useFirestore.ts');
    expect(h).toContain('perfilAdminCacheRef.current = {');
    expect(h).toContain('const userData = perfilAdminCacheRef.current');
    expect(h).not.toContain('const userDataRef = { current: userSnapInit');
  });
});
