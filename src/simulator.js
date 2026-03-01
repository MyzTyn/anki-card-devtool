function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hasValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  return Boolean(value);
}

function applyConditionals(template, data) {
  let output = template;
  let changed = true;

  while (changed) {
    changed = false;

    output = output.replace(
      /{{#\s*([a-zA-Z0-9_]+)\s*}}([\s\S]*?){{\/\s*\1\s*}}/g,
      (_, field, block) => {
        changed = true;
        return hasValue(data[field]) ? block : "";
      },
    );

    output = output.replace(
      /{{\^\s*([a-zA-Z0-9_]+)\s*}}([\s\S]*?){{\/\s*\1\s*}}/g,
      (_, field, block) => {
        changed = true;
        return hasValue(data[field]) ? "" : block;
      },
    );
  }

  return output;
}

function renderClozeMarkup(sourceText, side, activeClozeNumber = 1) {
  const text = String(sourceText ?? "");
  const clozePattern = /{{c(\d+)::([\s\S]*?)(?:::(.*?))?}}/g;

  return text.replace(
    clozePattern,
    (_, clozeNumberRaw, answerText, hintText) => {
      const clozeNumber = Number(clozeNumberRaw);
      const answer = String(answerText ?? "");
      const hint = String(hintText ?? "").trim();

      if (side === "front") {
        if (clozeNumber === activeClozeNumber) {
          const hiddenText = hint || "[...]";
          return `<span class="cloze">${escapeHtml(hiddenText)}</span>`;
        }

        return answer;
      }

      if (clozeNumber === activeClozeNumber) {
        return `<span class="cloze">${answer}</span>`;
      }

      return answer;
    },
  );
}

export function replaceFields(template, data, side, typedAnswer) {
  let output = applyConditionals(template, data);

  output = output.replace(/{{\s*cloze:([a-zA-Z0-9_]+)\s*}}/g, (_, fieldName) =>
    renderClozeMarkup(data[fieldName] ?? "", side),
  );

  Object.keys(data).forEach((key) => {
    if (key === "tags") {
      return;
    }

    const value = data[key] ?? "";
    const renderedValue = renderClozeMarkup(value, side);
    const pattern = new RegExp(`{{\\s*${key}\\s*}}`, "g");
    output = output.replace(pattern, renderedValue);
  });

  output = renderClozeMarkup(output, side);

  const tags = Array.isArray(data.tags)
    ? data.tags
    : String(data.tags ?? "")
        .split(/\s+/)
        .filter(Boolean);
  output = output.replace(/{{\s*Tags\s*}}/g, escapeHtml(tags.join(" ")));

  if (side === "front") {
    const typeInput = `<input id="typeInput" type="text" placeholder="Type answer..." value="${escapeHtml(typedAnswer)}" />`;
    output = output.replace(/{{\s*type:reading\s*}}/g, typeInput);
  } else {
    const expected = data.reading ?? "";
    const normalizedExpected = String(expected).trim();
    const normalizedTyped = String(typedAnswer).trim();
    const isCorrect =
      normalizedTyped.length > 0 && normalizedTyped === normalizedExpected;

    const resultHtml = isCorrect
      ? `<span class="typeGood">${escapeHtml(typedAnswer)}</span>`
      : `<span class="typeBad">${escapeHtml(typedAnswer)}</span> <span class="typeMissed">${escapeHtml(expected)}</span>`;

    output = output.replace(/{{\s*type:reading\s*}}/g, resultHtml);
  }

  return output;
}

export function buildPreviewDocument({ front, back, style, data }, state) {
  const side = state.side;
  const frontTemplate = front.replace(/{{\s*FrontSide\s*}}/g, "");
  const renderedFront = replaceFields(
    frontTemplate,
    data,
    "front",
    state.typedAnswer,
  );

  const html =
    side === "front"
      ? renderedFront
      : replaceFields(
          back.replace(/{{\s*FrontSide\s*}}/g, renderedFront),
          data,
          "back",
          state.typedAnswer,
        );

  const bridgeScript =
    side === "front"
      ? `<script>
const input = document.getElementById('typeInput');
if (input) {
  input.addEventListener('input', (event) => {
    parent.postMessage({ type: 'anki-type-input', value: event.target.value }, '*');
  });
}
document.body.addEventListener('click', (event) => {
  if (event.target && (event.target.closest('#typeInput') || event.target.closest('button') || event.target.closest('a'))) {
    return;
  }
  parent.postMessage({ type: 'anki-flip-request' }, '*');
});
</script>`
      : "";

  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>${style}</style>
  </head>
  <body class="card card1">
    ${html}
    ${bridgeScript}
  </body>
</html>`;
}
