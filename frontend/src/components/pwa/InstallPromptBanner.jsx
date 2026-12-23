import { useState } from "react";
import { Download, X } from "lucide-react";
import { usePwaInstall } from "../../hooks/usePwaInstall";

/**
 * The browser offers the install at any moment. With `page` (the path of the open
 * page) the banner waits for the next page, so it never pushes down what the user
 * is looking at.
 */
function InstallPromptBanner({ page }) {
  const { canInstall, isInstalled, promptInstall, dismissInstall } = usePwaInstall();
  const [offeredOn, setOfferedOn] = useState(null);
  const [pageChanged, setPageChanged] = useState(false);

  if (canInstall && page) {
    if (offeredOn === null) setOfferedOn(page);
    else if (offeredOn !== page && !pageChanged) setPageChanged(true);
  }

  if (!canInstall || isInstalled || (page && !pageChanged)) return null;

  return (
    <aside
      role="region"
      aria-label="Install BeeChef"
      className="border-b border-[#36583b]/15 bg-[#edf2e8] px-4 py-3 text-[#252a23]"
    >
      <div className="mx-auto flex w-full max-w-[1120px] flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#36583b] text-[#fbfaf6]">
            <Download aria-hidden="true" className="h-4 w-4" />
          </span>
          <p className="m-0 text-xs font-medium text-[#253b2d] sm:text-sm">
            Install BeeChef for home-screen launch and offline app shell access.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <button
            type="button"
            onClick={promptInstall}
            className="rounded-lg bg-[#36583b] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2a462e] sm:text-sm"
          >
            Install BeeChef
          </button>
          <button
            type="button"
            onClick={dismissInstall}
            className="inline-flex items-center gap-1 rounded-lg border border-[#36583b]/25 bg-white px-3 py-1.5 text-xs font-medium text-[#253b2d] transition-colors hover:bg-[#fbfaf6] sm:text-sm"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            Continue in browser
          </button>
        </div>
      </div>
    </aside>
  );
}

export default InstallPromptBanner;
