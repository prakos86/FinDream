import React from 'react';
import { useEffect, useRef, useState, startTransition } from 'react';
import { UserProfile, Transaccion, Sueno, Categoria, Suscripcion, GastoRecurrente } from '../types';
import { migrateLegacyEmailDoc } from '../userDoc';
import { resolverCategoriasCargadas } from '../categorias';
import { sanearAlertas, sanearPresupuestos, type Presupuesto } from '../presupuestos';
import { DURACION_AVISO_LOCAL_MS, type TriggerAviso } from '../components/AvisoGlobal';
import { debeMostrarAvisoLocal } from '../avisoLocal';
import { conservarRecurrentesDeOtrosPaises, recurrentesDelDocumento } from '../recurrentes';

export const useFirestore = (
  showSplash: boolean,
  userProfile: UserProfile,
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>,
  transacciones: Transaccion[],
  setTransacciones: React.Dispatch<React.SetStateAction<Transaccion[]>>,
  suenos: Sueno[],
  setSuenos: React.Dispatch<React.SetStateAction<Sueno[]>>,
  categorias: Omit<Categoria, 'monto'>[],
  setCategorias: React.Dispatch<React.SetStateAction<Omit<Categoria, 'monto'>[]>>,
  paymentMethods: string[],
  setPaymentMethods: React.Dispatch<React.SetStateAction<string[]>>,
  suscripciones: Suscripcion[],
  setSuscripciones: React.Dispatch<React.SetStateAction<Suscripcion[]>>,
  gastosRecurrentes: GastoRecurrente[],
  setGastosRecurrentes: React.Dispatch<React.SetStateAction<GastoRecurrente[]>>,
  triggerDynamicIsland: TriggerAviso,
  selectedLanguage: string,
  selectedCountry: 'CO' | 'CL',
  // Presupuestos: `presupuestos` y `alertasPresupuesto` se guardan junto a las transacciones;
  // `setDatosCargados(true)` avisa que ya llegó el primer snapshot (para no alertar por datos antiguos).
  setPresupuestos: React.Dispatch<React.SetStateAction<Presupuesto[]>>,
  setAlertasPresupuesto: React.Dispatch<React.SetStateAction<string[]>>,
  setDatosCargados: (cargados: boolean) => void,
  // Perfil users/{uid} recién leído (o null si no existe): completa la carga del país de la cuenta
  // si el getDoc inicial falló (ronda QA #28).
  alLeerPerfil?: (uid: string, perfil: any) => void,
  // Mismo perfil, para leer el plan de la cuenta (plan, planHasta, codigoCanjeado).
  alLeerPlan?: (uid: string, perfil: any) => void
) => {
  const alLeerPerfilRef = useRef(alLeerPerfil);
  alLeerPerfilRef.current = alLeerPerfil;
  const alLeerPlanRef = useRef(alLeerPlan);
  alLeerPlanRef.current = alLeerPlan;
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [isLocalMode, setIsLocalMode] = useState<boolean | null>(null);
  // Aviso «Modo Local Activo» solo para invitados y con la sesión ya resuelta (ronda QA #26):
  // al cerrar sesión se programaba con usuario null y salía encima del siguiente inicio de sesión.
  const avisoLocalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showSplashRef = useRef(showSplash);
  showSplashRef.current = showSplash;
  const cancelarAvisoLocal = () => {
    if (avisoLocalTimerRef.current) { clearTimeout(avisoLocalTimerRef.current); avisoLocalTimerRef.current = null; }
  };
  const [availableCountries, setAvailableCountries] = useState<('CO' | 'CL')[]>([]);
  const syncUnsubscribeRef = useRef<(() => void) | null>(null);
  // true mientras se borran los datos o la cuenta: no se escribe ni se escucha nada (si no, el listener
  // recrearía el documento con los datos en memoria).
  const sincronizacionDetenidaRef = useRef(false);
  // Cuentas no administradoras: última lista COMPLETA de recurrentes (ambos países) leída de users/{uid}.
  // Al guardar se conservan los del otro país que estén aquí (QA C1). null = aún no llega el primer snapshot.
  const recurrentesGuardadosRef = useRef<GastoRecurrente[] | null>(null);

  // Idioma actual para avisos que salen de listeners creados antes de cambiarlo
  // (QA: «Local Mode Active» salía en inglés con la app en ES al cerrar sesión).
  const idiomaRef = useRef(selectedLanguage);
  idiomaRef.current = selectedLanguage;

  const userProfileRef = useRef(userProfile);
  // Admin: el snapshot del país reconstruye el perfil con la copia del documento users/{uid}
  // leída al suscribirse. Si esa copia no se actualiza al guardar el perfil, cada snapshot
  // del país devolvía el celular anterior y el campo «volvía atrás» (en producción, en cada tecla).
  const perfilAdminCacheRef = useRef<Record<string, any>>({});
  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  // Los documentos se indexan por el uid de Firebase Auth (ver firestore.rules).
  // Sesiones anonimas o sin usuario => modo local (sin sincronizacion en la nube).
  const resolveUserId = (user: any): string | null => {
    if (!user || user.isAnonymous) return null;
    return user.uid || null;
  };

  // Categorias cargadas: agrega Salud/Servicios/Educacion una sola vez por usuario y pais
  // sin tocar las categorias personalizadas (ver resolverCategoriasCargadas).
  const cargarCategorias = (raw: unknown, uid: string): Omit<Categoria, 'monto'>[] => {
    const flagKey = `findream_cats_v2_${uid}_${selectedCountry}`;
    let yaFusionado = false;
    try { yaFusionado = localStorage.getItem(flagKey) === '1'; } catch (e) {}
    const res = resolverCategoriasCargadas(raw, yaFusionado);
    if (res.marcarFusionado) {
      try { localStorage.setItem(flagKey, '1'); } catch (e) {}
    }
    if (res.persistir) {
      pushToFirestore(undefined, undefined, undefined, res.lista);
    }
    return res.lista;
  };

  const pushToFirestore = async (
    updatedProfile?: UserProfile,
    updatedTransacciones?: Transaccion[],
    updatedSuenos?: Sueno[],
    updatedCategorias?: any[],
    updatedPaymentMethods?: string[],
    updatedSuscripciones?: Suscripcion[],
    updatedGastosRecurrentes?: GastoRecurrente[],
    updatedPresupuestos?: Presupuesto[],
    updatedAlertasPresupuesto?: string[]
  ) => {
    try {
      const { auth } = await import('../firebase');
      const user = auth.currentUser;
      
      const userRefId = resolveUserId(user);
      if (!userRefId || sincronizacionDetenidaRef.current) return;
      
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const userDocRef = doc(db, 'users', userRefId);
      const financialDocRef = doc(db, 'users', userRefId, 'paises', selectedCountry);
      const nowString = new Date().toISOString();
      const esAdmin = Boolean(userProfileRef.current?.correo?.toLowerCase().trim() === 'prakos@gmail.com' || (user?.email && user.email.toLowerCase().trim() === 'prakos@gmail.com'));
      
      if (!esAdmin) {
        const payload: any = { updatedAt: nowString };
        try { localStorage.setItem('finanza_last_local_update', nowString); } catch(e) {}

        if (updatedProfile) {
          payload.nombre = updatedProfile.nombre;
          payload.correo = updatedProfile.correo || (user?.email) || '';
          payload.celular = updatedProfile.celular;
          payload.productos = updatedProfile.productos || [];
          payload.portafolios = updatedProfile.portafolios || [];
          payload.suscripciones = updatedProfile.suscripciones || suscripciones;
          // Los recurrentes ya no se reescriben al guardar el perfil: solo se guardan desde
          // saveGastosRecurrentes. Al cambiar de país la lista en memoria queda vacía un instante,
          // y escribirla aquí podía borrar los del documento (QA C1).
        }
        
        if (updatedTransacciones) payload.transacciones = updatedTransacciones;
        if (updatedSuenos) payload.suenos = updatedSuenos;
        if (updatedCategorias) payload.categorias = updatedCategorias;
        if (updatedPaymentMethods) payload.paymentMethods = updatedPaymentMethods;
        if (updatedSuscripciones) payload.suscripciones = updatedSuscripciones;
        if (updatedGastosRecurrentes) {
          // Nunca borrar los recurrentes del otro país al guardar los de este (QA C1).
          payload.gastosRecurrentes = conservarRecurrentesDeOtrosPaises(
            updatedGastosRecurrentes,
            recurrentesGuardadosRef.current,
            selectedCountry === 'CL' ? 'CLP' : 'COP'
          ).map(g => ({ ...g }));
        }
        if (updatedPresupuestos) payload.presupuestos = updatedPresupuestos;
        if (updatedAlertasPresupuesto) payload.alertasPresupuesto = updatedAlertasPresupuesto;
        
        setIsSyncing(true);
        await setDoc(userDocRef, JSON.parse(JSON.stringify(payload)), { merge: true });
        setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        return;
      }

      const userPayload: any = { updatedAt: nowString };
      const financialPayload: any = { updatedAt: nowString };
      
      try { localStorage.setItem(`finanza_last_local_update_${selectedCountry}`, nowString); } catch(e) {}

      if (updatedProfile) {
        userPayload.nombre = updatedProfile.nombre;
        userPayload.correo = updatedProfile.correo || (user?.email) || '';
        userPayload.celular = updatedProfile.celular;
        // La copia que usa el snapshot del país queda con el perfil recién guardado.
        perfilAdminCacheRef.current = {
          ...perfilAdminCacheRef.current,
          nombre: updatedProfile.nombre,
          correo: userPayload.correo,
          celular: updatedProfile.celular,
          suscripciones: updatedProfile.suscripciones || perfilAdminCacheRef.current.suscripciones,
        };
        userPayload.suscripciones = updatedProfile.suscripciones || suscripciones;
        // Mantener en raiz para compatibilidad legacy, y escribir en financial para nueva estructura
        userPayload.gastosRecurrentes = gastosRecurrentes.map(g => ({ ...g }));
        
        if (updatedProfile.productos) financialPayload.productos = updatedProfile.productos;
        if (updatedProfile.portafolios) financialPayload.portafolios = updatedProfile.portafolios;
        // Guardar solo los recurrentes del pais activo en el documento de ese pais
        financialPayload.gastosRecurrentes = gastosRecurrentes
          .filter(g => g.paisMoneda === (selectedCountry === 'CL' ? 'CLP' : 'COP'))
          .map(g => ({ ...g }));
      }
      
      if (updatedTransacciones) financialPayload.transacciones = updatedTransacciones;
      if (updatedSuenos) financialPayload.suenos = updatedSuenos;
      if (updatedCategorias) financialPayload.categorias = updatedCategorias;
      if (updatedPaymentMethods) financialPayload.paymentMethods = updatedPaymentMethods;
      if (updatedSuscripciones) userPayload.suscripciones = updatedSuscripciones;
      if (updatedPresupuestos) financialPayload.presupuestos = updatedPresupuestos;
      if (updatedAlertasPresupuesto) financialPayload.alertasPresupuesto = updatedAlertasPresupuesto;
      if (updatedGastosRecurrentes) {
        userPayload.gastosRecurrentes = updatedGastosRecurrentes.map(g => ({ ...g }));
        financialPayload.gastosRecurrentes = updatedGastosRecurrentes
          .filter(g => g.paisMoneda === (selectedCountry === 'CL' ? 'CLP' : 'COP'))
          .map(g => ({ ...g }));
      }
      
      setIsSyncing(true);
      await Promise.all([
        Object.keys(userPayload).length > 1 ? setDoc(userDocRef, JSON.parse(JSON.stringify(userPayload)), { merge: true }) : Promise.resolve(),
        Object.keys(financialPayload).length > 1 ? setDoc(financialDocRef, JSON.parse(JSON.stringify(financialPayload)), { merge: true }) : Promise.resolve()
      ]);
      setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (e) {
      console.error("Firestore cloud backup failed:", e);
    } finally {
      setIsSyncing(false);
    }
  };

  const syncWithFirestore = async (user: any) => {
    if (sincronizacionDetenidaRef.current) return;
    // Otra sesión u otro usuario: la lista guardada conocida se vuelve a leer del snapshot.
    recurrentesGuardadosRef.current = null;
    setIsSyncing(true);
    try {
      const { doc, setDoc, getDoc, onSnapshot } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      const userRefId = resolveUserId(user);
      if (!userRefId) {
        setIsSyncing(false);
        setIsLocalMode(true);
        cancelarAvisoLocal();
        avisoLocalTimerRef.current = setTimeout(async () => {
          avisoLocalTimerRef.current = null;
          const { auth } = await import('../firebase');
          if (!debeMostrarAvisoLocal({ usuario: auth.currentUser, splashVisible: showSplashRef.current })) return;
          const es = idiomaRef.current !== 'EN';
          triggerDynamicIsland(
            es ? 'Modo Local Activo' : 'Local Mode Active',
            es ? 'Tus datos no se respaldan en la nube. Inicia sesión con Google o con tu correo y contraseña para sincronizar.' : 'Your data is only stored locally. Sign in with Google or email and password to sync.',
            false,
            DURACION_AVISO_LOCAL_MS
          );
        }, 2000);
        return; 
      }
      
      setIsLocalMode(false);
      cancelarAvisoLocal();

      // Migracion unica users/{email} -> users/{uid} (solo con correo verificado)
      try {
        await migrateLegacyEmailDoc(user);
      } catch (e) {
        console.warn("Legacy email doc migration failed", e);
      }

      const userDocRef = doc(db, 'users', userRefId);
      const esAdmin = Boolean(userProfileRef.current?.correo?.toLowerCase().trim() === 'prakos@gmail.com' || (user?.email && user.email.toLowerCase().trim() === 'prakos@gmail.com'));

      // Una sola ida y vuelta: lista de paises + documento del usuario en paralelo
      let prefetchedUserSnap: any = null;
      try {
        const [coSnap, clSnap, userSnap] = await Promise.all([
          getDoc(doc(db, 'users', userRefId, 'paises', 'CO')),
          getDoc(doc(db, 'users', userRefId, 'paises', 'CL')),
          getDoc(userDocRef)
        ]);
        prefetchedUserSnap = userSnap;
        alLeerPerfilRef.current?.(userRefId, userSnap.exists() ? userSnap.data() : null);
        alLeerPlanRef.current?.(userRefId, userSnap.exists() ? userSnap.data() : null);
        const available: ('CO' | 'CL')[] = [];
        if (coSnap.exists()) available.push('CO');
        if (clSnap.exists()) available.push('CL');
        setAvailableCountries(available);
      } catch (e) {
        console.warn("Loading available countries snapshot failed", e);
      }

      if (!esAdmin) {
        if (syncUnsubscribeRef.current) syncUnsubscribeRef.current();

        syncUnsubscribeRef.current = onSnapshot(userDocRef, (docSnap) => {
          if (!docSnap.metadata.hasPendingWrites) {
            alLeerPerfilRef.current?.(userRefId, docSnap.exists() ? docSnap.data() : null);
            alLeerPlanRef.current?.(userRefId, docSnap.exists() ? docSnap.data() : null);
          }
          if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.nombre) {
              const loadedProfile: UserProfile = {
                nombre: data.nombre,
                correo: data.correo || (user?.email) || '',
                celular: data.celular || '',
                productos: data.productos || [],
                portafolios: data.portafolios || [],
                suscripciones: data.suscripciones || []
              };
              setUserProfile(loadedProfile);
              localStorage.setItem('finanza_user_profile_v2', JSON.stringify(loadedProfile));
            }
            // Siempre setear aunque sea array vacio — evita que queden datos del pais anterior
            const txRaw = Array.isArray(data.transacciones)
              ? data.transacciones
              : [];
            setTransacciones(txRaw.map((t: any) => ({
              ...t,
              monto: Math.abs(Number(t.monto) || 0)
            })));
            setSuenos(Array.isArray(data.suenos) ? data.suenos : []);
            setCategorias(cargarCategorias(data.categorias, userRefId));
            setPaymentMethods(Array.isArray(data.paymentMethods)
              ? data.paymentMethods
              : ['Efectivo', 'Tarjeta de Debito', 'Tarjeta de Credito', 'Transferencia Bancaria']);
            if (Array.isArray(data.suscripciones)) setSuscripciones(data.suscripciones);
            
            // Para no-admin, gastosRecurrentes viene del mismo documento unico (no tiene subcol paises).
            // Se cargan los de AMBOS países (la pantalla filtra por país al mostrarlos): si aquí se
            // filtraban, el siguiente guardado borraba los del otro país del documento (QA C1).
            const gastosRec = recurrentesDelDocumento(data.gastosRecurrentes);
            recurrentesGuardadosRef.current = gastosRec;
            setGastosRecurrentes(gastosRec);
            // Presupuestos: se guardan todos (de cada moneda) en el documento unico; la pantalla filtra por moneda
            setPresupuestos(sanearPresupuestos(data.presupuestos));
            setAlertasPresupuesto(sanearAlertas(data.alertasPresupuesto));
            setDatosCargados(true);
            
            setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            setIsSyncing(false);
          } else {
            // First login initialization
            setDatosCargados(true);
            const payload = {
              nombre: userProfileRef.current.nombre || (user?.displayName) || 'Invitado',
              correo: userProfileRef.current.correo || (user?.email) || '',
              celular: userProfileRef.current.celular || '',
              productos: userProfileRef.current.productos || [],
              transacciones, suenos, categorias, paymentMethods, suscripciones,
              gastosRecurrentes: gastosRecurrentes.map(g => ({ ...g })),
              updatedAt: new Date().toISOString()
            };
            setDoc(userDocRef, payload, { merge: true }).catch(e => console.error(e));
            setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            setIsSyncing(false);
          }
        }, (e) => {
           console.error("Firestore onSnapshot error:", e);
           setIsSyncing(false);
        });
        return;
      }

      const countryDocRef = doc(db, 'users', userRefId, 'paises', selectedCountry);

      // MIGRATION BLOCK: Migrate legacy `users/{userId}` financial data to `users/{userId}/paises/CO` if applicable.
      try {
         const userDocSnap = prefetchedUserSnap ?? await getDoc(userDocRef);
         if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            if (data.transacciones || data.productos || data.paymentMethods) {
               const coDocSnap = await getDoc(doc(db, 'users', userRefId, 'paises', 'CO'));
               if (!coDocSnap.exists()) {
                  await setDoc(doc(db, 'users', userRefId, 'paises', 'CO'), {
                     transacciones: data.transacciones || [],
                     suenos: data.suenos || [],
                     categorias: data.categorias || [],
                     productos: data.productos || [],
                     portafolios: data.portafolios || [],
                     paymentMethods: data.paymentMethods || [],
                     suscripciones: data.suscripciones || [],
                     updatedAt: new Date().toISOString()
                  }, { merge: false });
               }
            }
         }
      } catch (e) {
         console.warn("Migration check failed", e);
      }

      if (syncUnsubscribeRef.current) syncUnsubscribeRef.current();

      // Cargar userData una sola vez antes de suscribirse para evitar el round-trip bloqueante dentro de onSnapshot (FIX 5)
      const userSnapInit = prefetchedUserSnap ?? await getDoc(userDocRef);
      perfilAdminCacheRef.current = userSnapInit.exists() ? userSnapInit.data() : {};

      // Suscribirse al snapshot del pais sin round-trip adicional (FIX 5)
      syncUnsubscribeRef.current = onSnapshot(countryDocRef, (countrySnap) => {
        const userData = perfilAdminCacheRef.current; // copia al día del perfil del admin

        if (countrySnap.exists()) {
          const financialData = countrySnap.data();
          
          // Envolver actualizaciones de estado en startTransition para batching (FIX 4)
          startTransition(() => {
            if (userData.nombre || (user?.displayName)) {
              const loadedProfile: UserProfile = {
                nombre: userData.nombre || (user?.displayName) || 'Invitado',
                correo: userData.correo || (user?.email) || '',
                celular: userData.celular || '',
                productos: financialData.productos || [],
                portafolios: financialData.portafolios || [],
                suscripciones: userData.suscripciones || []
              };
              setUserProfile(loadedProfile);
              localStorage.setItem(`finanza_user_profile_v2_${selectedCountry}`, JSON.stringify(loadedProfile));
            }
            // Siempre setear aunque sea array vacio — evita que queden datos del pais anterior
            const txRaw = Array.isArray(financialData.transacciones)
              ? financialData.transacciones
              : [];
            setTransacciones(txRaw.map((t: any) => ({
              ...t,
              monto: Math.abs(Number(t.monto) || 0)
            })));
            setSuenos(Array.isArray(financialData.suenos) ? financialData.suenos : []);
            setCategorias(cargarCategorias(financialData.categorias, userRefId));
            setPaymentMethods(Array.isArray(financialData.paymentMethods)
              ? financialData.paymentMethods
              : ['Efectivo', 'Tarjeta de Debito', 'Tarjeta de Credito', 'Transferencia Bancaria']);
            if (Array.isArray(userData.suscripciones)) setSuscripciones(userData.suscripciones);
            
            // Leer de financialData primero; si vacio, hacer fallback a userData (datos legacy admin)
            const gastosRecFinancial = financialData.gastosRecurrentes || [];
            const gastosRecLegacy = (userData.gastosRecurrentes || [])
              .filter((g: any) => {
                const monedaActiva = selectedCountry === 'CL' ? 'CLP' : 'COP';
                return !g.paisMoneda ? selectedCountry === 'CO' : g.paisMoneda === monedaActiva;
              });
            const gastosRec = gastosRecFinancial.length > 0 ? gastosRecFinancial : gastosRecLegacy;
            setGastosRecurrentes(gastosRec);
            setPresupuestos(sanearPresupuestos(financialData.presupuestos));
            setAlertasPresupuesto(sanearAlertas(financialData.alertasPresupuesto));
            setDatosCargados(true);
            
            setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            setIsSyncing(false);
          });
        } else {
          setDatosCargados(true);
          // First login initialization for this ecosystem
          const payloadFinancial: any = {
            productos: selectedCountry === 'CO' ? (userProfileRef.current.productos || []) : [],
            portafolios: selectedCountry === 'CO' ? (userProfileRef.current.portafolios || []) : [],
            transacciones: selectedCountry === 'CO' ? transacciones : [],
            suenos: selectedCountry === 'CO' ? suenos : [],
            categorias: categorias,
            paymentMethods: selectedCountry === 'CO' ? paymentMethods : ['Efectivo', 'Tarjeta de Débito', 'Tarjeta de Crédito', 'Transferencia Bancaria'],
            gastosRecurrentes: gastosRecurrentes.filter(g => g.paisMoneda === (selectedCountry === 'CL' ? 'CLP' : 'COP')).map(g => ({ ...g })),
            updatedAt: new Date().toISOString()
          };
          const payloadUser: any = {
            nombre: userProfileRef.current.nombre || userData.nombre || (user?.displayName) || 'Invitado',
            correo: userProfileRef.current.correo || userData.correo || (user?.email) || '',
            celular: userProfileRef.current.celular || userData.celular || '',
            suscripciones: suscripciones,
            gastosRecurrentes: gastosRecurrentes.map(g => ({ ...g })),
            updatedAt: new Date().toISOString()
          };
          
          setDoc(userDocRef, payloadUser, { merge: true }).catch(e => console.error(e));
          setDoc(countryDocRef, payloadFinancial).catch(e => console.error(e));
          startTransition(() => {
            setLastSyncedTime(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            setIsSyncing(false);
          });
        }
      }, (e) => {
        console.error("Firestore onSnapshot error:", e);
        setIsSyncing(false);
      });

    } catch (e) {
      console.error("Firestore setup failed:", e);
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    // Resetear datos al cambiar de pais para evitar mostrar datos del pais anterior
    setTransacciones([]);
    setSuenos([]);
    setCategorias([]);
    setGastosRecurrentes([]);
    setPaymentMethods([]);
    setPresupuestos([]);
    setAlertasPresupuesto([]);
    setDatosCargados(false);

    let unsubscribe: (() => void) | null = null;
    let cancelado = false;
    const initAuthSync = async () => {
      try {
        const { auth } = await import('../firebase');
        // Esperar a que Firebase restaure la sesión guardada antes de decidir: al recargar,
        // `auth.currentUser` es null unos instantes y la app entraba en "Modo Local" con totales en $0 (QA M1).
        try { await auth.authStateReady(); } catch (e) { /* sigue con lo que haya */ }
        if (cancelado) return;
        // onAuthStateChanged se dispara de inmediato con el usuario actual, así que no hace falta otra llamada.
        unsubscribe = auth.onAuthStateChanged((user) => {
          if (!showSplash) syncWithFirestore(user);
        });
      } catch (e) {
        console.error("Auth initialization failed:", e);
      }
    };
    initAuthSync();
    return () => {
      cancelado = true;
      cancelarAvisoLocal();
      if (unsubscribe) unsubscribe();
      if (syncUnsubscribeRef.current) syncUnsubscribeRef.current();
    };
  }, [showSplash, selectedCountry]);

  /**
   * Marca alertas de presupuesto que la app no pudo mostrar (app en segundo plano y sin notificación local)
   * para que el cron del servidor las entregue por push. Se guarda junto a `alertasPresupuesto`, con arrayUnion
   * para no pisar lo que el servidor haya escrito.
   */
  const marcarAlertasPendientesPush = async (claves: string[]) => {
    if (claves.length === 0) return;
    try {
      const { auth, db } = await import('../firebase');
      const user = auth.currentUser;
      const userRefId = resolveUserId(user);
      if (!userRefId || sincronizacionDetenidaRef.current) return;
      const { doc, setDoc, arrayUnion } = await import('firebase/firestore');
      const esAdmin = Boolean(userProfileRef.current?.correo?.toLowerCase().trim() === 'prakos@gmail.com' || (user?.email && user.email.toLowerCase().trim() === 'prakos@gmail.com'));
      const ref = esAdmin ? doc(db, 'users', userRefId, 'paises', selectedCountry) : doc(db, 'users', userRefId);
      await setDoc(ref, { alertasPendientesPush: arrayUnion(...claves) }, { merge: true });
    } catch (e) {
      console.warn('No se pudieron marcar alertas pendientes de push', e);
    }
  };

  /** Corta el listener y bloquea escrituras (antes de "Borrar mis datos" / "Eliminar mi cuenta"). */
  const detenerSincronizacion = () => {
    sincronizacionDetenidaRef.current = true;
    if (syncUnsubscribeRef.current) {
      syncUnsubscribeRef.current();
      syncUnsubscribeRef.current = null;
    }
  };

  return { isSyncing, lastSyncedTime, pushToFirestore, isLocalMode, availableCountries, marcarAlertasPendientesPush, detenerSincronizacion };
};
