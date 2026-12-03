import { useCallback, useEffect, useState } from "react";

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const checkConnection = useCallback(async () => {
    setChecking(true);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setIsOnline(false);
        return false;
      }
      if (typeof fetch === "function") {
        const res = await fetch("/manifest.webmanifest", { cache: "no-store" });
        const online = res.ok;
        setIsOnline(online);
        return online;
      }
      const online = typeof navigator !== "undefined" ? navigator.onLine : true;
      setIsOnline(online);
      return online;
    } catch {
      setIsOnline(false);
      return false;
    } finally {
      setChecking(false);
    }
  }, []);

  return { isOnline, checking, checkConnection };
}
