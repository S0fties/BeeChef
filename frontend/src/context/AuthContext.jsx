import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ApiError, api, getToken, setToken } from "../services/api";

const AuthContext = createContext(null);
const CACHED_USER_KEY = "cached_user";

function getCachedUser() {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setCachedUser(user) {
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // Ignore storage quota or serialization errors.
  }
}

async function fetchSessionResult() {
  try {
    const me = await api.me();
    return { status: "ok", user: me };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return { status: "unauthorized" };
    }
    return { status: "offline", user: getCachedUser() };
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const applySessionResult = useCallback((result) => {
    if (result.status === "ok") {
      setUser(result.user);
      setCachedUser(result.user);
    } else if (result.status === "unauthorized") {
      setToken(null);
      setCachedUser(null);
      setUser(null);
    } else if (result.user) {
      setUser(result.user);
    }
  }, []);

  // On page load, restore the session if a token is stored.
  useEffect(() => {
    if (!getToken()) return;
    fetchSessionResult()
      .then(applySessionResult)
      .finally(() => setLoading(false));
  }, [applySessionResult]);

  const retrySession = useCallback(async () => {
    if (!getToken()) {
      setCachedUser(null);
      setUser(null);
      setLoading(false);
      return false;
    }
    const result = await fetchSessionResult();
    applySessionResult(result);
    setLoading(false);
    return result.status === "ok";
  }, [applySessionResult]);

  const login = async (email, password) => {
    const { access_token } = await api.login({ email, password });
    setToken(access_token);
    const me = await api.me();
    setCachedUser(me);
    setUser(me);
  };

  const register = async ({ email, password, name, surname, user_name }) => {
    await api.register({ email, password, name, surname, user_name });
    await login(email, password); // log in right after registering
  };

  const changePassword = async ({ email, current_password, new_password }) => {
    await api.changePassword({ email, current_password, new_password });
  };

  const changeUsername = async (user_name) => {
    const updated = await api.changeUsername({ new_user_name: user_name });
    const nextUser = updated?.user_name ? updated : { ...user, user_name };
    setCachedUser(nextUser);
    setUser(nextUser);
    return nextUser;
  };

  const logout = () => {
    setToken(null);
    setCachedUser(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, changePassword, changeUsername, logout, retrySession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
