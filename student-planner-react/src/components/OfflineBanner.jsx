import { useOfflineState } from "../api/offlineStore.js";
import { useAuth } from "../auth/authContext.js";

const formatSavedAt = (time) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(time);

function OfflineBanner() {
  const { isAuthenticated } = useAuth();
  const { offline, showingSaved, savedAt } = useOfflineState();
  if (!isAuthenticated || (!offline && !showingSaved)) return null;

  return (
    <aside className={`offline-banner${offline ? "" : " offline-banner--online"}`} role="status">
      <p>
        <strong>{offline ? "You’re offline." : "You’re back online."}</strong>{" "}
        {!offline ? "Refresh to see the latest."
          : showingSaved ? `Showing your planner as saved ${formatSavedAt(savedAt)}. You can’t make changes until you’re connected.`
            : "You can’t make changes until you’re connected."}
      </p>
      <button type="button" onClick={() => window.location.reload()}>{offline ? "Try again" : "Refresh"}</button>
    </aside>
  );
}
export default OfflineBanner;
