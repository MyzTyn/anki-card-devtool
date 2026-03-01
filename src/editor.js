export function setupAceEditor(elementId, mode, value) {
  const editor = ace.edit(elementId);
  editor.setTheme("ace/theme/github");
  editor.session.setMode(mode);
  editor.setOptions({
    fontSize: "13px",
    useWorker: false,
    enableBasicAutocompletion: true,
    enableLiveAutocompletion: true,
    enableSnippets: true,
    tabSize: 2,
    useSoftTabs: true,
    wrap: true,
  });
  editor.setValue(value, -1);
  return editor;
}

export function formatEditorByName(editors, name) {
  const editor = editors[name];
  if (!editor) {
    return;
  }

  if (name === "data") {
    try {
      const parsed = JSON.parse(editor.getValue());
      editor.setValue(JSON.stringify(parsed, null, 2), -1);
      return;
    } catch {
      throw new Error("Cannot format data.json because JSON is invalid.");
    }
  }

  const beautify = ace.require("ace/ext/beautify");
  beautify.beautify(editor.session);
}

export function formatAllEditors(editors) {
  formatEditorByName(editors, "front");
  formatEditorByName(editors, "back");
  formatEditorByName(editors, "style");
  formatEditorByName(editors, "data");
}

export function syncEditorResize(editors) {
  Object.values(editors).forEach((editor) => editor.resize());
}
