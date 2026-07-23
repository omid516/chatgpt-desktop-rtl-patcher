'use strict';

const MARKER = 'CHATGPT_DESKTOP_RTL_PATCH_V1';

function css(fontCss) {
  return `\n/* ${MARKER} */\n${fontCss}
:where([dir="auto"], .markdown, .prose, [data-message-author-role], [role="article"],
  [contenteditable="true"], textarea:not([data-code-editor]), input[type="text"], article, main p) {
  unicode-bidi: plaintext;
  text-align: start;
}
:where(.markdown, .prose, [data-message-author-role], [role="article"],
  [contenteditable="true"], textarea:not([data-code-editor]), input[type="text"],
  article, main p, h1, h2, h3, h4, h5, h6) {
  font-family: "Vazirmatn RTL Patch", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
:where(pre, code, kbd, samp, [data-code-editor], .monaco-editor, .cm-editor,
  .CodeMirror, .xterm, .terminal, .diff-editor, [data-language],
  [data-testid*="terminal"], [data-testid*="code"], [data-testid*="diff"],
  [class*="json-view"], [class*="syntax-"], [class*="file-path"]) {
  direction: ltr !important;
  text-align: left !important;
  unicode-bidi: isolate !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
}
/* /${MARKER} */\n`;
}

module.exports = { MARKER, css };
