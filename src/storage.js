import {
  ACTIVE_PROJECT_KEY,
  LEGACY_PROJECT_KEY,
  PROJECTS_KEY,
} from "./constants.js";

export function getStoredProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    return parsed;
  } catch {
    return {};
  }
}

export function setStoredProjects(projects) {
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function migrateLegacyProjectIfNeeded() {
  const legacyRaw = localStorage.getItem(LEGACY_PROJECT_KEY);
  if (!legacyRaw) {
    return;
  }

  const current = getStoredProjects();
  if (Object.keys(current).length > 0) {
    localStorage.removeItem(LEGACY_PROJECT_KEY);
    return;
  }

  try {
    const project = JSON.parse(legacyRaw);
    current["Migrated Project"] = project;
    setStoredProjects(current);
    localStorage.removeItem(LEGACY_PROJECT_KEY);
    localStorage.setItem(ACTIVE_PROJECT_KEY, "Migrated Project");
  } catch {
    localStorage.removeItem(LEGACY_PROJECT_KEY);
  }
}

export function getActiveProjectName() {
  return localStorage.getItem(ACTIVE_PROJECT_KEY) || "";
}

export function setActiveProjectName(name) {
  localStorage.setItem(ACTIVE_PROJECT_KEY, name || "");
}
