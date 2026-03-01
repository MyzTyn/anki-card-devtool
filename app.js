import { defaults } from "./src/constants.js";
import {
  getActiveProjectName,
  getStoredProjects,
  migrateLegacyProjectIfNeeded,
  setActiveProjectName,
  setStoredProjects,
} from "./src/storage.js";
import {
  formatAllEditors,
  formatEditorByName,
  setupAceEditor,
  syncEditorResize,
} from "./src/editor.js";
import { buildPreviewDocument } from "./src/simulator.js";

const state = {
  side: "front",
  typedAnswer: "",
  currentProjectName: "",
  activeTab: "front",
};

const editors = {};

function elementById(id) {
  return document.getElementById(id);
}

function setStatus(message) {
  elementById("statusText").textContent = message;
}

function getProjectNameInput() {
  return elementById("projectNameInput");
}

function getProjectSelect() {
  return elementById("projectSelect");
}

function getProjectData() {
  let parsedData;
  try {
    parsedData = JSON.parse(editors.data.getValue());
  } catch {
    throw new Error("data.json is not valid JSON.");
  }

  return {
    front: editors.front.getValue(),
    back: editors.back.getValue(),
    style: editors.style.getValue(),
    data: parsedData,
  };
}

function applyProjectToEditors(project) {
  editors.front.setValue(project.front ?? defaults.front, -1);
  editors.back.setValue(project.back ?? defaults.back, -1);
  editors.style.setValue(project.style ?? defaults.style, -1);
  editors.data.setValue(
    JSON.stringify(project.data ?? defaults.data, null, 2),
    -1,
  );
}

function populateProjectChoices(selectedName = "") {
  const select = getProjectSelect();
  const projects = getStoredProjects();
  const names = Object.keys(projects).sort((first, second) =>
    first.localeCompare(second),
  );

  select.innerHTML = "";
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent =
    names.length > 0 ? "Select saved project" : "No saved projects";
  select.appendChild(placeholder);

  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });

  const targetName = selectedName || state.currentProjectName;
  select.value = names.includes(targetName) ? targetName : "";
}

function rememberActiveProject(name) {
  state.currentProjectName = name || "";
  setActiveProjectName(state.currentProjectName);
  getProjectNameInput().value = state.currentProjectName;
  populateProjectChoices(state.currentProjectName);
}

function getNextDefaultProjectName(projects) {
  let index = 1;
  while (projects[`Project ${index}`]) {
    index += 1;
  }
  return `Project ${index}`;
}

function refreshPreview() {
  try {
    const project = getProjectData();
    const previewDocument = buildPreviewDocument(project, state);
    elementById("previewFrame").srcdoc = previewDocument;
    setStatus(`Preview updated (${state.side} side).`);
  } catch (error) {
    setStatus(error.message);
  }
}

function selectTab(tabName) {
  state.activeTab = tabName;

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.tab === tabName);
  });

  document.querySelectorAll(".editor-pane").forEach((pane) => {
    pane.classList.toggle("is-active", pane.dataset.pane === tabName);
  });

  const editor = editors[tabName];
  if (editor) {
    editor.resize();
    editor.focus();
  }
}

function formatActiveEditor() {
  try {
    formatEditorByName(editors, state.activeTab);
    refreshPreview();
    setStatus(`Formatted ${state.activeTab} source.`);
  } catch (error) {
    setStatus(error.message);
  }
}

function saveProject() {
  try {
    formatAllEditors(editors);
    const project = getProjectData();
    const projects = getStoredProjects();
    const typedName = String(getProjectNameInput().value || "").trim();
    const currentName = state.currentProjectName;

    let projectName = currentName;

    if (!projectName && typedName) {
      projectName = typedName;
    }

    if (projectName && typedName && typedName !== projectName) {
      if (projects[typedName]) {
        setStatus(`Project name already exists: ${typedName}`);
        return;
      }

      if (projects[projectName]) {
        delete projects[projectName];
      }
      projectName = typedName;
    }

    if (!projectName) {
      projectName = getNextDefaultProjectName(projects);
    }

    projects[projectName] = project;
    setStoredProjects(projects);
    rememberActiveProject(projectName);
    refreshPreview();
    setStatus(`Saved project: ${projectName}.`);
  } catch (error) {
    setStatus(error.message);
  }
}

function loadProject() {
  const selectedName = String(getProjectSelect().value || "").trim();
  if (!selectedName) {
    setStatus("Select a project to load.");
    return;
  }

  const projects = getStoredProjects();
  if (!projects[selectedName]) {
    setStatus("Selected project was not found.");
    return;
  }

  applyProjectToEditors(projects[selectedName]);
  rememberActiveProject(selectedName);
  refreshPreview();
  setStatus(`Loaded project: ${selectedName}.`);
}

function deleteProject() {
  const selectedName = String(getProjectSelect().value || "").trim();
  if (!selectedName) {
    setStatus("Select a project to delete.");
    return;
  }

  const projects = getStoredProjects();
  if (!projects[selectedName]) {
    setStatus("Selected project was not found.");
    return;
  }

  delete projects[selectedName];
  setStoredProjects(projects);
  if (state.currentProjectName === selectedName) {
    rememberActiveProject("");
  } else {
    populateProjectChoices(state.currentProjectName);
  }
  setStatus(`Deleted project: ${selectedName}.`);
}

function resetProject() {
  applyProjectToEditors(defaults);
  rememberActiveProject("");
  state.side = "front";
  state.typedAnswer = "";
  refreshPreview();
  setStatus("Project reset to defaults.");
}

function downloadFile(fileName, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function exportRawFile(kind) {
  try {
    const project = getProjectData();
    if (kind === "front") {
      downloadFile("front.html", project.front, "text/html");
    }
    if (kind === "back") {
      downloadFile("back.html", project.back, "text/html");
    }
    if (kind === "style") {
      downloadFile("style.css", project.style, "text/css");
    }
    setStatus(`Exported ${kind} file.`);
  } catch (error) {
    setStatus(error.message);
  }
}

function minifyHtml(html) {
  return html
    .replace(/<!--([\s\S]*?)-->/g, "")
    .replace(/>\s+</g, "><")
    .replace(/\n+/g, "")
    .trim();
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s*([{}:;,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .replace(/\n+/g, "")
    .trim();
}

async function exportOptimizedBuild() {
  try {
    const project = getProjectData();
    const minFront = minifyHtml(project.front);
    const minBack = minifyHtml(project.back);
    const minStyle = minifyCss(project.style);

    const zip = new window.JSZip();
    zip.file("front.html", minFront);
    zip.file("back.html", minBack);
    zip.file("style.css", minStyle);

    const content = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 9 },
    });

    const url = URL.createObjectURL(content);
    const link = document.createElement("a");
    link.href = url;
    link.download = "anki-card-template-optimized.zip";
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Optimized build exported (front.html, back.html, style.css).");
  } catch (error) {
    setStatus(error.message);
  }
}

function handleSaveShortcut(event) {
  const isSaveKey = event.key.toLowerCase() === "s";
  const hasModifier = event.metaKey || event.ctrlKey;
  if (!isSaveKey || !hasModifier) {
    return;
  }

  event.preventDefault();

  if (state.currentProjectName) {
    saveProject();
    return;
  }

  saveProject();
}

function handleFormatShortcut(event) {
  const isFormatKey = event.key.toLowerCase() === "f";
  const hasModifier = event.metaKey || event.ctrlKey;
  if (!isFormatKey || !hasModifier || !event.shiftKey) {
    return;
  }

  event.preventDefault();
  formatActiveEditor();
}

function wireEvents() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.tab));
  });

  elementById("newProjectBtn").addEventListener("click", resetProject);
  elementById("saveProjectBtn").addEventListener("click", saveProject);
  elementById("deleteProjectBtn").addEventListener("click", deleteProject);
  elementById("formatCodeBtn").addEventListener("click", formatActiveEditor);
  elementById("runPreviewBtn").addEventListener("click", refreshPreview);
  elementById("projectSelect").addEventListener("change", (event) => {
    const selectedName = String(event.target.value || "").trim();
    getProjectNameInput().value = selectedName;
    if (selectedName) {
      loadProject();
    }
  });

  elementById("showFrontBtn").addEventListener("click", () => {
    state.side = "front";
    refreshPreview();
  });
  elementById("showBackBtn").addEventListener("click", () => {
    state.side = "back";
    refreshPreview();
  });
  elementById("flipBtn").addEventListener("click", () => {
    state.side = state.side === "front" ? "back" : "front";
    refreshPreview();
  });

  elementById("exportFrontBtn").addEventListener("click", () =>
    exportRawFile("front"),
  );
  elementById("exportBackBtn").addEventListener("click", () =>
    exportRawFile("back"),
  );
  elementById("exportStyleBtn").addEventListener("click", () =>
    exportRawFile("style"),
  );
  elementById("exportBuildBtn").addEventListener("click", exportOptimizedBuild);

  Object.values(editors).forEach((editor) => {
    editor.session.on("change", () => {
      window.clearTimeout(editor.__refreshTimer);
      editor.__refreshTimer = window.setTimeout(refreshPreview, 300);
    });
  });

  window.addEventListener("message", (event) => {
    if (!event.data || !event.data.type) {
      return;
    }

    if (event.data.type === "anki-type-input") {
      state.typedAnswer = String(event.data.value ?? "");
      return;
    }

    if (event.data.type === "anki-flip-request" && state.side === "front") {
      state.side = "back";
      refreshPreview();
    }
  });

  window.addEventListener("keydown", handleSaveShortcut);
  window.addEventListener("keydown", handleFormatShortcut);
  window.addEventListener("resize", () => syncEditorResize(editors));
}

function initializeEditors() {
  editors.front = setupAceEditor(
    "frontEditor",
    "ace/mode/html",
    defaults.front,
  );
  editors.back = setupAceEditor("backEditor", "ace/mode/html", defaults.back);
  editors.style = setupAceEditor("styleEditor", "ace/mode/css", defaults.style);
  editors.data = setupAceEditor(
    "dataEditor",
    "ace/mode/json",
    JSON.stringify(defaults.data, null, 2),
  );
}

function loadActiveProjectOnStartup() {
  const projects = getStoredProjects();
  const activeName = getActiveProjectName();
  if (!activeName || !projects[activeName]) {
    populateProjectChoices("");
    return false;
  }

  applyProjectToEditors(projects[activeName]);
  rememberActiveProject(activeName);
  setStatus(`Loaded saved project: ${activeName}.`);
  return true;
}

function init() {
  initializeEditors();
  migrateLegacyProjectIfNeeded();
  wireEvents();
  selectTab("front");

  if (loadActiveProjectOnStartup()) {
    refreshPreview();
    return;
  }

  refreshPreview();
}

init();
