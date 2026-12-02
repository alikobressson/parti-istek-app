const VOTER_STORAGE_KEY = "deckrequest_voter_id_v1";

function createUuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "voter_" + Math.random().toString(36).slice(2) + "_" + Date.now().toString(36);
}

function getCookieVoterId() {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)deckrequest_vid=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookieVoterId(id) {
  if (typeof document === "undefined") return;
  document.cookie = `deckrequest_vid=${encodeURIComponent(id)}; max-age=31536000; path=/; SameSite=Lax`;
}

export function getVoterId() {
  let existing = null;
  try {
    existing = localStorage.getItem(VOTER_STORAGE_KEY);
  } catch {
    existing = null;
  }

  if (!existing) {
    existing = getCookieVoterId();
  }

  if (!existing) {
    existing = createUuid();
  }

  try {
    localStorage.setItem(VOTER_STORAGE_KEY, existing);
  } catch {
    // localStorage kapalıysa cookie yedek kalır
  }
  setCookieVoterId(existing);

  return existing;
}