// VEYL 5.0 Browser Companion — Manifest V3 Service Worker
async function pushToVeyl(payload) {
  try {
    await fetch("http://127.0.0.1:48917/page", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch {}
}

chrome.action.onClicked.addListener(tab => {
  if (!tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: "VEYL_EXTRACT_PAGE" }, resp => {
    if (resp?.ok) pushToVeyl(resp);
  });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "VEYL_PUSH_PAGE" && msg.payload) {
    pushToVeyl(msg.payload).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "VEYL_OPEN_TABS" && Array.isArray(msg.urls)) {
    const allowed = msg.urls.filter(u => /^https?:\/\//i.test(u)).slice(0, 8);
    Promise.all(allowed.map(url => chrome.tabs.create({ url, active: false })))
      .then(tabs => sendResponse({ ok: true, count: tabs.length }))
      .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});
