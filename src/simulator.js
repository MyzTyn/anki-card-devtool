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

function buildTypeAnswerDiff(expectedRaw, typedRaw) {
  const expected = String(expectedRaw ?? "").trim();
  const typed = String(typedRaw ?? "").trim();

  if (typed.length > 0 && typed === expected) {
    const matched = typed
      .split("")
      .map((char) => `<span class="typeGood">${escapeHtml(char)}</span>`)
      .join("");
    return `<span class="typeLine typeTyped">${matched}</span>`;
  }

  const maxLength = Math.max(expected.length, typed.length);

  const typedLine = [];
  const answerLine = [];

  for (let index = 0; index < maxLength; index += 1) {
    const typedChar = typed[index] ?? "";
    const expectedChar = expected[index] ?? "";

    if (typedChar && expectedChar && typedChar === expectedChar) {
      typedLine.push(`<span class="typeGood">${escapeHtml(typedChar)}</span>`);
      answerLine.push(
        `<span class="typeGood">${escapeHtml(expectedChar)}</span>`,
      );
      continue;
    }

    if (typedChar) {
      typedLine.push(`<span class="typeBad">${escapeHtml(typedChar)}</span>`);
    } else if (expectedChar) {
      typedLine.push('<span class="typeMissed">-</span>');
    }

    if (expectedChar) {
      answerLine.push(
        `<span class="typeMissed">${escapeHtml(expectedChar)}</span>`,
      );
    }
  }

  const typedHtml = typedLine.join("") || '<span class="typeMissed">-</span>';
  const answerHtml =
    answerLine.join("") ||
    `<span class="typeMissed">${escapeHtml(expected)}</span>`;

  return `<span class="typeLine typeTyped">${typedHtml}</span><br><span class="typeArrow">↓</span><br><span class="typeLine typeExpected">${answerHtml}</span>`;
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
    output = output.replace(/{{\s*type:[a-zA-Z0-9_]+\s*}}/g, typeInput);
  } else {
    output = output.replace(/{{\s*type:([a-zA-Z0-9_]+)\s*}}/g, (_, fieldName) =>
      buildTypeAnswerDiff(data[fieldName] ?? "", typedAnswer),
    );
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

  const fallbackTypeStyle = `.typeLine{display:inline-block;margin:2px 0;letter-spacing:.02em}.typeArrow{display:inline-block;margin:2px 0;color:#64748b}.typeGood,.typeBad,.typeMissed{display:inline-block;padding:0 2px;border-radius:0}.typeGood{color:#166534;background:#dcfce7}.typeBad{color:#991b1b;background:#fee2e2}.typeMissed{color:#475569;background:#e2e8f0}`;

  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>${style}</style>
    <style>${fallbackTypeStyle}</style>
  </head>
  <body class="card card1">
    ${html}
    ${bridgeScript}
  </body>
</html>`;
}
