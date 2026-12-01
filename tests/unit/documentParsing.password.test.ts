import { describe, it, expect, vi, beforeEach } from 'vitest';

const getDocument = vi.fn();
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  version: '0.0.0-test',
  getDocument: (args: unknown) => getDocument(args),
}));

import { extractPdfText } from '../../src/documentParsing';

const file = new File([new Uint8Array([1, 2, 3])], 'protegido.pdf', { type: 'application/pdf' });

describe('extractPdfText con PDF protegido', () => {
  beforeEach(() => getDocument.mockReset());

  it('envia la contrasena a pdfjs', async () => {
    getDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({ getTextContent: async () => ({ items: [{ str: 'hola' }, { str: 'mundo' }] }) }),
      }),
    });
    const text = await extractPdfText(file, 'secreto');
    expect(getDocument).toHaveBeenCalledWith(expect.objectContaining({ password: 'secreto' }));
    expect(text).toBe('hola mundo\n');
  });

  it('propaga PasswordException para que la UI pida la contrasena', async () => {
    const err = Object.assign(new Error('No password given'), { name: 'PasswordException' });
    getDocument.mockReturnValue({ promise: Promise.reject(err) });
    await expect(extractPdfText(file)).rejects.toMatchObject({ name: 'PasswordException' });
  });
});
