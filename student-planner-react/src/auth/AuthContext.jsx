import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearSavedData } from "../api/offlineStore.js";
import { prepareOffline } from "../api/prepareOffline.js";
import { DATA_CHANGED_EVENT, setUnauthenticatedHandler } from "../api/apiClient.js";
import { refreshSubscription, turnOffNotifications } from "../utils/pushNotifications.js";
import { getCurrentUser, loginUser, logoutUser, registerUser } from "./authApi.js";
import { AuthContext } from "./authContext.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const signedInRef = useRef(false);

  useEffect(() => { signedInRef.current = Boolean(user); }, [user]);

  // Save every page's data for offline use: once the current page has loaded, and again after changes.
  const readyUserId = user?.onboardingCompleted ? user.id : null;
  useEffect(() => {
    if (!readyUserId || !import.meta.env.PROD) return undefined;
    refreshSubscription();
    let timer;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(prepareOffline, 4000);
    };
    schedule();
    window.addEventListener(DATA_CHANGED_EVENT, schedule);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, schedule);
    };
  }, [readyUserId]);

  // Any request can discover that the session ended. Signed-out visitors also get 401s.
  useEffect(() => {
    setUnauthenticatedHandler(() => {
      if (!signedInRef.current) return;
      signedInRef.current = false;
      setSessionExpired(true);
      setUser(null);
    });
    return () => setUnauthenticatedHandler(null);
  }, []);

  // Only a 401 means signed out. Anything else leaves the session state unknown.
  const handleRestoreError = useCallback((error) => {
    setConnectionFailed(error.status !== 401);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getCurrentUser();
      setConnectionFailed(false);
      setUser(response.user);
      return response.user;
    } catch (error) {
      handleRestoreError(error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [handleRestoreError]);

  useEffect(() => {
    let isActive = true;

    getCurrentUser()
      .then((response) => {
        if (isActive) setUser(response.user);
      })
      .catch((error) => {
        if (isActive) handleRestoreError(error);
      })
      .finally(() => {
        if (isActive) setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [handleRestoreError]);

  async function register(credentials) {
    await clearSavedData(); // Never mix two people's data on a shared device.
    const response = await registerUser(credentials);
    setSessionExpired(false);
    setUser(response.user);
    return response.user;
  }

  async function login(credentials) {
    await clearSavedData(); // Never mix two people's data on a shared device.
    const response = await loginUser(credentials);
    setSessionExpired(false);
    setUser(response.user);
    return response.user;
  }

  async function logout() {
    // Only the server can end the session: its cookie is HttpOnly. If this fails, stay signed in.
    // The next person on this device must not get this person's notifications.
    await turnOffNotifications().catch(() => {});
    await logoutUser();
    await clearSavedData();
    setUser(null);
  }

  function updateUser(nextUser) {
    // Merge, so a response with fewer fields cannot drop ones that routing depends on.
    setUser((current) => (current && nextUser ? { ...current, ...nextUser } : nextUser));
  }

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    connectionFailed,
    sessionExpired,
    register,
    login,
    logout,
    refreshUser,
    updateUser,
  }), [user, loading, connectionFailed, sessionExpired, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
