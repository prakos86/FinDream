import {
  CORREO_CONSENT_VERSION,
  IA_CONSENT_VERSION,
  METODOS_CONSENTIMIENTO,
  PRIVACIDAD_VERSION,
  TERMINOS_VERSION,
  type IdiomaLegal,
  type MetodoConsentimiento,
  type PaisLegal,
  type TipoConsentimiento,
} from './versiones';

export const CLAVE_GOOGLE_LEGAL = 'findream_legal_google';
export const CLAVE_IA_LOCAL = 'findream_ia_finn';

export interface LegalConsent {
  termsVersion: string;
  privacyVersion: string;
  acceptedAt?: unknown;
  method: MetodoConsentimiento;
  declaredAdult: true;
  language: IdiomaLegal;
  country: PaisLegal | null;
}

export interface FeatureConsent {
  granted: boolean;
  version?: string;
  at?: unknown;
  revokedAt?: unknown;
}

export const consentimientoLegalVigente = (c: unknown): boolean => {
  if (!c || typeof c !== 'object') return false;
  const x = c as Record<string, unknown>;
  return x.termsVersion === TERMINOS_VERSION
    && x.privacyVersion === PRIVACIDAD_VERSION
    && x.declaredAdult === true
    && typeof x.method === 'string'
    && (METODOS_CONSENTIMIENTO as string[]).includes(x.method);
};

export const featureConsentida = (c: unknown, version?: string): boolean => {
  if (!c || typeof c !== 'object') return false;
  const x = c as Record<string, unknown>;
  if (x.granted !== true) return false;
  if (version && x.version && x.version !== version) return false;
  return true;
};

export const iaFinnPermitida = (featureConsents: unknown): boolean => {
  if (!featureConsents || typeof featureConsents !== 'object') return false;
  return featureConsentida((featureConsents as Record<string, unknown>).iaFinn, IA_CONSENT_VERSION);
};

export const correoBancarioAutorizado = (featureConsents: unknown): boolean => {
  if (!featureConsents || typeof featureConsents !== 'object') return false;
  return featureConsentida((featureConsents as Record<string, unknown>).correoBancario, CORREO_CONSENT_VERSION);
};

export const marcarCasillaGoogle = () => {
  try { sessionStorage.setItem(CLAVE_GOOGLE_LEGAL, '1'); } catch { /* sin almacenamiento */ }
};

export const tomarCasillaGoogle = (): boolean => {
  try {
    const v = sessionStorage.getItem(CLAVE_GOOGLE_LEGAL) === '1';
    sessionStorage.removeItem(CLAVE_GOOGLE_LEGAL);
    return v;
  } catch {
    return false;
  }
};

export const paisLegalDe = (v: unknown): PaisLegal | null => (v === 'CO' || v === 'CL' ? v : null);

const fs = async () => {
  const [{ db }, f] = await Promise.all([import('../firebase'), import('firebase/firestore')]);
  return { db, ...f };
};

export const leerConsentimientos = async (uid: string): Promise<{ legalConsent: unknown; featureConsents: unknown }> => {
  const { db, doc, getDoc } = await fs();
  const snap = await getDoc(doc(db, 'users', uid));
  const data = snap.exists() ? snap.data() : {};
  return { legalConsent: data?.legalConsent ?? null, featureConsents: data?.featureConsents ?? null };
};

export const guardarConsentimientoLegal = async (opts: {
  uid: string;
  method: MetodoConsentimiento;
  language: IdiomaLegal;
  country: PaisLegal | null;
}): Promise<void> => {
  const { db, doc, setDoc, collection, addDoc, serverTimestamp } = await fs();
  const legalConsent = {
    termsVersion: TERMINOS_VERSION,
    privacyVersion: PRIVACIDAD_VERSION,
    acceptedAt: serverTimestamp(),
    method: opts.method,
    declaredAdult: true as const,
    language: opts.language,
    country: opts.country,
  };
  await setDoc(doc(db, 'users', opts.uid), { legalConsent }, { merge: true });
  await addDoc(collection(db, 'users', opts.uid, 'consentLog'), {
    type: 'legal',
    action: 'granted',
    termsVersion: TERMINOS_VERSION,
    privacyVersion: PRIVACIDAD_VERSION,
    method: opts.method,
    declaredAdult: true,
    at: serverTimestamp(),
  });
};

export const guardarConsentimientoFuncion = async (opts: {
  uid: string;
  tipo: Exclude<TipoConsentimiento, 'legal'>;
  granted: boolean;
  version?: string;
}): Promise<void> => {
  const { db, doc, setDoc, collection, addDoc, serverTimestamp } = await fs();
  const ahora = serverTimestamp();
  const entrada: FeatureConsent = opts.granted
    ? { granted: true, version: opts.version, at: ahora, revokedAt: null }
    : { granted: false, version: opts.version, revokedAt: ahora };
  await setDoc(doc(db, 'users', opts.uid), { featureConsents: { [opts.tipo]: entrada } }, { merge: true });
  const evento: Record<string, unknown> = {
    type: opts.tipo,
    action: opts.granted ? 'granted' : 'revoked',
    at: ahora,
  };
  if (opts.version) evento.version = opts.version;
  await addDoc(collection(db, 'users', opts.uid, 'consentLog'), evento);
};
