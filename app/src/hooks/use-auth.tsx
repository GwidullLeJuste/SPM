/**
 * Contexte d'authentification : utilisateur courant, rôle, actions de connexion.
 *
 *   const { user, role, loading, signIn, signOut } = useAuth();
 */
import { montre } from "@/montre";
import type { User as FirebaseUser } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import {
  ACCOUNT_DISABLED_MESSAGE,
  NO_PROFILE_MESSAGE,
  authErrorMessage,
  loadSession,
  sendPasswordReset as sendPasswordResetService,
  signIn as signInService,
  signOut as signOutService,
  subscribeToSession,
  type AuthSession,
} from "@/services/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { oublierTout } from "@/services/file-envoi";
import { oublierAppareil } from "@/services/notifications";
import { auth } from "@/services/firebase";
import type { AppUser, Role } from "@/types/models";
import { abonnementsPartages, cleCompte } from "@/lib/abonnements-partages";
import { definirCompteStockage } from "@/lib/hors-ligne/compte";
import { effacerAutresComptes } from "@/lib/hors-ligne/stockage";
import {
  MESSAGE_FIN_SESSION,
  codeErreur,
  genreErreur,
  surAccesRefuse,
} from "@/lib/session";

interface AuthContextValue {
  /** Profil applicatif (users/{uid}) ; null si déconnecté */
  user: AppUser | null;
  firebaseUser: FirebaseUser | null;
  role: Role | null;
  isAdmin: boolean;
  /** true tant que l'état de connexion initial n'est pas connu */
  loading: boolean;
  /** Dernier message d'erreur (français), ex. compte désactivé */
  error: string | null;
  clearError: () => void;
  /** Lève une AuthError (message français) en cas d'échec */
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  /** Recharge le rôle (jeton forcé) et le profil Firestore */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Attend la promesse, mais pas plus de `ms` millisecondes (erreurs ignorées). */
function auPlus(ms: number, p: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    p.catch(() => undefined).finally(() => {
      clearTimeout(t);
      resolve();
    });
  });
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Une session était ouverte / la personne a demandé la déconnexion
  const connecte = useRef(false);
  const volontaire = useRef(false);

  const applySession = useCallback((next: AuthSession | null) => {
    // Déconnexion qui ne vient pas de la personne (compte désactivé, droits changés,
    // session coupée par l'administrateur) : on explique pourquoi sur l'écran de connexion
    if (!next && connecte.current && !volontaire.current)
      setError((e) => e ?? MESSAGE_FIN_SESSION);
    connecte.current = !!next?.user && !!next.role && next.user.active;
    // Données gardées sur le téléphone : seulement celles de ce compte ; celles d'un autre
    // compte (déconnexion imposée sans effacement) sont effacées dès qu'il se connecte
    const uid = connecte.current && next?.user ? next.user.uid : null;
    definirCompteStockage(uid);
    if (uid) effacerAutresComptes(uid);
    if (next && (!next.user || !next.role)) {
      setError(NO_PROFILE_MESSAGE);
      setSession(null);
      void signOutService().catch(() => undefined);
    } else if (next?.user && !next.user.active) {
      setError(ACCOUNT_DISABLED_MESSAGE);
      setSession(null);
      void signOutService().catch(() => undefined);
    } else {
      setSession(next);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    return subscribeToSession(applySession, (message) => {
      connecte.current = false;
      definirCompteStockage(null);
      setError(message);
      setSession(null);
      setLoading(false);
      void signOutService().catch(() => undefined);
    });
  }, [applySession]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    await signInService(email, password);
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    volontaire.current = true;
    // Sans réseau, le serveur ne répond pas : on n'attend pas plus de 3 s
    // (sinon le bouton « Se déconnecter » semble bloqué)
    await auPlus(3000, oublierAppareil());
    // La montre se déconnecte aussi (si elle est à portée, sinon dès qu'elle l'est)
    await auPlus(3000, montre.deconnecter());
    // La signature mémorisée de l'intervenant ne reste pas sur l'appareil
    const cles = (await AsyncStorage.getAllKeys().catch(() => [])).filter((k) =>
      k.startsWith("spm-signature-"),
    );
    if (cles.length)
      await AsyncStorage.multiRemove(cles).catch(() => undefined);
    const uid = auth.currentUser?.uid;
    // plus rien d'ouvert en attente de fermeture n'écrit sur le téléphone après l'effacement
    abonnementsPartages.fermerInutilises();
    try {
      await signOutService();
    } finally {
      connecte.current = false;
      volontaire.current = false;
    }
    // rien ne reste sur le téléphone de ce compte : données gardées, envois en attente,
    // session. Déconnexions forcées (compte désactivé, profil absent) : rien n'est effacé
    // tout de suite (envois en attente), mais chaque envoi ne part qu'avec le compte qui l'a
    // fait (file-envoi) et les données gardées d'un compte ne sont lues que par lui, puis
    // effacées dès qu'un autre compte se connecte (hors-ligne/compte).
    oublierTout(uid);
  }, []);

  const refresh = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      applySession(await loadSession(current, true));
    } catch (e) {
      setError(authErrorMessage(e));
    }
  }, [applySession]);

  // Lecture refusée par les règles (compte désactivé, droits changés pendant que l'appli est
  // ouverte) : le jeton est relu au serveur. Session coupée → déconnexion avec un message ;
  // rôle changé → l'interface suit sans redémarrer. Sans réseau : rien ne change.
  useEffect(
    () =>
      surAccesRefuse(() => {
        const current = auth.currentUser;
        if (!current) return;
        loadSession(current, true).then(applySession, (e: unknown) => {
          // Réseau absent ou erreur passagère : la session reste ouverte
          if (genreErreur(codeErreur(e)) !== "session") return;
          connecte.current = false;
          definirCompteStockage(null);
          setError(MESSAGE_FIN_SESSION);
          setSession(null);
          void signOutService().catch(() => undefined);
        });
      }),
    [applySession],
  );

  const clearError = useCallback(() => setError(null), []);

  // Abonnements partagés (use-collection) : ceux d'un autre compte que plus personne ne
  // suit sont fermés tout de suite, sans attendre le délai de fermeture
  const compte = cleCompte(session?.user, session?.role);
  useEffect(() => abonnementsPartages.changerCompte(compte), [compte]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      firebaseUser: session?.firebaseUser ?? null,
      role: session?.role ?? null,
      isAdmin: session?.role === "admin",
      loading,
      error,
      clearError,
      signIn,
      signOut,
      sendPasswordReset: sendPasswordResetService,
      refresh,
    }),
    [session, loading, error, clearError, signIn, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>.");
  return ctx;
}
