import { useCallback, useEffect, useState } from "react";

const DISMISS_KEY = "beechef_pwa_install_dismissed";

function isStandaloneMode() {
  if (typeof window === "undefined") return false;
  const mediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  return Boolean(mediaStandalone || window.navigator?.standalone === true);
}

function isDismissedForSession() {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(isStandaloneMode);
  const [dismissed, setDismissed] = useState(isDismissedForSession);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return null;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
    return choice?.outcome ?? null;
  }, [deferredPrompt]);

  const dismissInstall = useCallback(() => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    setDismissed(true);
  }, []);

  const canInstall = Boolean(deferredPrompt) && !isInstalled && !dismissed;

  return { canInstall, isInstalled, promptInstall, dismissInstall };
}
