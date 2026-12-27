import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setUnauthenticatedHandler } from "../api/apiClient.js";
import { getCurrentUser, loginUser, logoutUser, registerUser } from "./authApi.js";
import { AuthContext } from "./authContext.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const signedInRef = useRef(false);

  useEffect(() => { signedInRef.current = Boolean(user); }, [user]);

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
    const response = await registerUser(credentials);
    setSessionExpired(false);
    setUser(response.user);
    return response.user;
  }

  async function login(credentials) {
    const response = await loginUser(credentials);
    setSessionExpired(false);
    setUser(response.user);
    return response.user;
  }

  async function logout() {
    // Only the server can end the session: its cookie is HttpOnly. If this fails, stay signed in.
    await logoutUser();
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
