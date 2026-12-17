export class AccessEndedError extends Error {
  readonly reason: "denied" | "expired";

  constructor(reason: "denied" | "expired") {
    super("Access to this view ended.");
    this.name = "AccessEndedError";
    this.reason = reason;
  }
}

export const hasExpired = (expiresAt: number | undefined): boolean =>
  expiresAt !== undefined && expiresAt <= Date.now();

const maxTimeoutDelay = 2_147_483_647;

export const watchExpiry = (expiresAt: number, onExpiry: () => void) => {
  let timeout: number;
  const schedule = () => {
    timeout = window.setTimeout(
      recheck,
      Math.min(Math.max(0, expiresAt - Date.now()), maxTimeoutDelay)
    );
  };
  const recheck = () => {
    window.clearTimeout(timeout);
    if (hasExpired(expiresAt)) {
      onExpiry();
    } else {
      schedule();
    }
  };
  schedule();
  window.addEventListener("pageshow", recheck);
  document.addEventListener("visibilitychange", recheck);
  return () => {
    window.clearTimeout(timeout);
    window.removeEventListener("pageshow", recheck);
    document.removeEventListener("visibilitychange", recheck);
  };
};
