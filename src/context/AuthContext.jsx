import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as firebaseSignOut, onAuthStateChanged,
  GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup, updateProfile as firebaseUpdateProfile,
  sendEmailVerification, sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../firebase';
import { errorMessage, flush, readCache, setApiUser, urls, userApi, writeCache } from '../api';

const AuthContext = createContext(null);
const ADMIN_EMAIL = 'rithwikracharla@gmail.com'; // only decides what is shown; the server does its own check
const RECENT_LOGIN_MS = 4 * 60_000; // Firebase refuses to delete a login that is not recent

const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [loading, setLoading] = useState(true);

  const saveProfile = useCallback((uid, next) => {
    setProfile(next);
    writeCache(urls.user(uid), next);
  }, []);

  /** One request that creates the account if needed and returns it complete. */
  const syncProfile = useCallback(async (firebaseUser) => {
    setProfileError(null);
    try {
      const name = firebaseUser.displayName?.trim().slice(0, 80);
      const { data } = await userApi.sync({ timezone: deviceTimezone(), ...(name ? { display_name: name } : {}) });
      if (auth.currentUser?.uid === firebaseUser.uid) saveProfile(firebaseUser.uid, data);
    } catch (err) {
      setProfileError(errorMessage(err));
    }
  }, [saveProfile]);

  useEffect(() => onAuthStateChanged(auth, (firebaseUser) => {
    // Firebase signs people in the moment they register, before they verify
    const usable = firebaseUser?.emailVerified ? firebaseUser : null;
    setApiUser(usable?.uid ?? null);
    setUser(usable);
    setProfile(usable ? readCache(urls.user(usable.uid)) ?? null : null);
    setLoading(false);
    if (usable) syncProfile(usable);
  }), [syncProfile]);

  const signUp = async (email, password) => {
    try {
      const { user: created } = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(created);
      await firebaseSignOut(auth);
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  const signIn = async (email, password) => {
    try {
      const { user: found } = await signInWithEmailAndPassword(auth, email, password);
      if (found.emailVerified) return { error: null };
      await sendEmailVerification(found).catch(() => {}); // rate-limited if one was just sent
      await firebaseSignOut(auth);
      return { error: new Error('Please verify your email first. We have sent you a new link.') };
    } catch (error) {
      return { error };
    }
  };

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  const signOut = async () => {
    await Promise.race([flush(), new Promise(r => setTimeout(r, 3000))]); // last chance to send unsaved changes
    return firebaseSignOut(auth);
  };

  /** changes: any of display_name, photoURL, onboardingCompleted */
  const updateProfile = async (changes) => {
    try {
      const { data } = await userApi.sync(changes);
      if (changes.display_name) await firebaseUpdateProfile(auth.currentUser, { displayName: changes.display_name }).catch(() => {});
      saveProfile(auth.currentUser.uid, data);
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  /** Confirms the login first: deleting the data and then failing would leave a broken account. */
  const deleteAccount = async () => {
    const current = auth.currentUser;
    try {
      if (Date.now() - Date.parse(current.metadata.lastSignInTime) > RECENT_LOGIN_MS) {
        if (!current.providerData.some(p => p.providerId === 'google.com')) {
          return { error: new Error('For your security, sign out, sign in again, then delete your account.') };
        }
        await reauthenticateWithPopup(current, new GoogleAuthProvider());
      }
      await userApi.deleteUser(current.uid);
      await current.delete();
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  const resetPassword = async (email) => {
    try {
      await sendPasswordResetEmail(auth, email);
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  return (
    <AuthContext.Provider value={{
      user, profile, profileError, loading, isAdmin: user?.email === ADMIN_EMAIL,
      signUp, signIn, signInWithGoogle, signOut, updateProfile, deleteAccount, resetPassword,
      patchProfile: (changes) => user && saveProfile(user.uid, { ...profile, ...changes }),
      refreshProfile: () => (user ? syncProfile(user) : undefined)
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
