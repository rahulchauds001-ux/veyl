// VEYL 5.0 Page Helper — Sends selected text or page text to VEYL only when requested or on text selection.
// Never reads password inputs or sensitive form fields.
function extractSafePage() {
  const active = document.activeElement;
  const isPassword = active && active.tagName === "INPUT" && active.type === "password";
  const selection = isPassword ? "" : (window.getSelection?.()?.toString() || "").trim();
  return {
    title: document.title || "",
    url: location.href,
    selection: selection.slice(0, 2000),
    text: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 8000)
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "VEYL_EXTRACT_PAGE") {
    sendResponse({ ok: true, ...extractSafePage() });
  }
});

let selTimer = null;
document.addEventListener("mouseup", () => {
  clearTimeout(selTimer);
  selTimer = setTimeout(() => {
    const snap = extractSafePage();
    if (snap.selection.length >= 2) {
      chrome.runtime.sendMessage({ type: "VEYL_PUSH_PAGE", payload: snap });
    }
  }, 260);
});
