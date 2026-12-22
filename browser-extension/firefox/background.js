// LockIn Distraction Guard — Manifest V3 Background Script (Chrome & Firefox)
// No state is kept in global variables: everything is persisted in storage.local.

const api = typeof browser !== "undefined" ? browser : chrome;
const ALARM_NAME = "lockin-guard-poll";
const DEFAULT_ENDPOINT = "http://127.0.0.1:47821";

function normalizeHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function hostMatchesBlocked(hostname, blockedDomains) {
  if (!hostname || !Array.isArray(blockedDomains)) return null;
  for (const domain of blockedDomains) {
    const clean = String(domain).toLowerCase().replace(/^www\./, "").trim();
    if (!clean) continue;
    if (hostname === clean || hostname.endsWith(`.${clean}`)) {
      return clean;
    }
  }
  return null;
}

async function getConfig() {
  const stored = await api.storage.local.get([
    "endpointUrl",
    "pairingToken",
    "lastStatus",
    "lastCheckedAt",
  ]);
  return {
    endpointUrl: stored.endpointUrl || DEFAULT_ENDPOINT,
    pairingToken: stored.pairingToken || "",
    lastStatus: stored.lastStatus || null,
    lastCheckedAt: stored.lastCheckedAt || 0,
  };
}

async function fetchGuardStatus(force = false) {
  const { endpointUrl, pairingToken, lastStatus, lastCheckedAt } =
    await getConfig();

  if (!pairingToken) {
    await updateBadge("OFF", "#52525b");
    return { connected: false, reason: "no_token", status: null };
  }

  // Throttle rapid tab events to at most once every 2.5 seconds unless forced
  if (!force && lastStatus && Date.now() - lastCheckedAt < 2500) {
    return { connected: true, reason: "cached", status: lastStatus };
  }

  try {
    const resp = await fetch(`${endpointUrl}/v1/guard-status`, {
      method: "GET",
      headers: {
        "X-LockIn-Token": pairingToken,
      },
      cache: "no-store",
    });

    if (resp.status === 401) {
      await api.storage.local.set({
        lastStatus: null,
        connectionState: "unauthorized",
        lastCheckedAt: Date.now(),
      });
      await updateBadge("!", "#d97706");
      return { connected: false, reason: "unauthorized", status: null };
    }

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const data = await resp.json();
    await api.storage.local.set({
      lastStatus: data,
      connectionState: "connected",
      lastCheckedAt: Date.now(),
    });

    if (data.activeWorkSession) {
      await updateBadge("ON", "#d6a354");
    } else {
      await updateBadge("", "#52525b");
    }

    return { connected: true, reason: "ok", status: data };
  } catch {
    await api.storage.local.set({
      lastStatus: null,
      connectionState: "offline",
      lastCheckedAt: Date.now(),
    });
    await updateBadge("", "#52525b");
    return { connected: false, reason: "offline", status: null };
  }
}

async function updateBadge(text, color) {
  try {
    await api.action.setBadgeText({ text });
    if (text) {
      await api.action.setBadgeBackgroundColor({ color });
    }
  } catch {
    // Ignore badge errors on unsupported contexts
  }
}

async function checkTab(tab, status) {
  if (!tab || !tab.id || !tab.url || !status || !status.activeWorkSession) {
    return;
  }
  const host = normalizeHost(tab.url);
  if (!host) return;

  const matched = hostMatchesBlocked(host, status.blockedDomains);
  if (!matched) return;

  const params = new URLSearchParams({
    site: matched,
    task: status.taskTitle || "Focus session",
    left: String(status.remainingSeconds || 0),
  });
  const blockedUrl = api.runtime.getURL(`blocked.html?${params.toString()}`);

  try {
    await api.tabs.update(tab.id, { url: blockedUrl });
  } catch {
    // Tab may have closed before redirect
  }
}

async function checkAllOpenTabs(force = false) {
  const result = await fetchGuardStatus(force);
  if (!result.connected || !result.status || !result.status.activeWorkSession) {
    return result;
  }
  const tabs = await api.tabs.query({});
  for (const tab of tabs) {
    await checkTab(tab, result.status);
  }
  return result;
}

async function ensureAlarm() {
  try {
    await api.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
  } catch {
    // Fallback to 1-minute alarm on older engines
    await api.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  }
}

api.runtime.onInstalled.addListener(async () => {
  await ensureAlarm();
  await fetchGuardStatus(true);
});

api.runtime.onStartup.addListener(async () => {
  await ensureAlarm();
  await fetchGuardStatus(true);
});

api.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await checkAllOpenTabs(true);
  }
});

api.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "loading") return;
  const result = await fetchGuardStatus(false);
  if (result.connected && result.status) {
    await checkTab(tab, result.status);
  }
});

api.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await api.tabs.get(tabId);
    const result = await fetchGuardStatus(false);
    if (result.connected && result.status) {
      await checkTab(tab, result.status);
    }
  } catch {
    // Ignore if tab no longer exists
  }
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === "SAVE_CONFIG") {
        const endpoint = String(message.endpointUrl || DEFAULT_ENDPOINT)
          .trim()
          .replace(/\/+$/, "");
        const token = String(message.pairingToken || "").trim();
        await api.storage.local.set({
          endpointUrl: endpoint || DEFAULT_ENDPOINT,
          pairingToken: token,
        });
        const check = await checkAllOpenTabs(true);
        sendResponse({ ok: true, check });
        return;
      }

      if (message?.type === "GET_STATUS") {
        const config = await getConfig();
        const check = await fetchGuardStatus(Boolean(message.force));
        sendResponse({ ok: true, config, check });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message" });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  })();
  return true;
});
