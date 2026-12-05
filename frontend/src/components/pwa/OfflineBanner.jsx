import { WifiOff } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

function OfflineBanner({ onRetry }) {
  const { isOnline, checking, checkConnection } = useOnlineStatus();
  const auth = useAuth();

  if (isOnline) return null;

  const handleRetry = async () => {
    const online = await checkConnection();
    if (onRetry) {
      await onRetry(online);
      return;
    }
    if (online && auth?.retrySession) {
      await auth.retrySession();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-30 border-b border-[#d4a017]/40 bg-[#253b2d] px-4 py-2.5 pt-[max(10px,env(safe-area-inset-top))] text-[#fbfaf6] shadow-sm"
    >
      <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0 text-[#d4a017]" />
          <span>
            You are offline. Cached app shell loaded — network features are unavailable.
          </span>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          disabled={checking}
          className="shrink-0 rounded-lg border border-[#d4a017] bg-[#36583b] px-3 py-1 text-xs font-semibold text-[#fbfaf6] transition-colors hover:bg-[#2a462e] disabled:opacity-60"
        >
          {checking ? "Retrying..." : "Retry"}
        </button>
      </div>
    </div>
  );
}

export default OfflineBanner;
