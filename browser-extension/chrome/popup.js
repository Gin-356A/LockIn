const api = typeof browser !== "undefined" ? browser : chrome;

const dotEl = document.getElementById("status-dot");
const badgeEl = document.getElementById("badge-text");
const statusBox = document.getElementById("status-box");
const tokenInput = document.getElementById("token-input");
const endpointInput = document.getElementById("endpoint-input");
const form = document.getElementById("config-form");

function renderStatus(check) {
  dotEl.className = "dot";
  if (!check || !check.connected) {
    if (check?.reason === "no_token") {
      badgeEl.textContent = "Not paired";
      statusBox.textContent =
        "Paste your pairing token from LockIn → Settings → Distraction Guard to connect.";
    } else if (check?.reason === "unauthorized") {
      badgeEl.textContent = "Invalid token";
      statusBox.textContent =
        "LockIn rejected this token. Copy the latest token from LockIn Settings.";
    } else {
      badgeEl.textContent = "App offline";
      statusBox.textContent =
        "Could not reach LockIn on 127.0.0.1. Make sure the LockIn desktop app is open.";
    }
    return;
  }

  const s = check.status;
  if (s?.activeWorkSession) {
    dotEl.classList.add("active");
    badgeEl.textContent = "Blocking active";
    const mins = Math.ceil((s.remainingSeconds || 0) / 60);
    const count = (s.blockedDomains || []).length;
    statusBox.textContent = `Focusing on "${s.taskTitle || "task"}" (${mins}m left). Guarding ${count} blocked website${count === 1 ? "" : "s"}.`;
  } else {
    dotEl.classList.add("connected");
    badgeEl.textContent = "Connected · Idle";
    const count = (s?.blockedDomains || []).length;
    statusBox.textContent = `Connected to LockIn. Sites are unlocked until you start a work session (${count} website${count === 1 ? "" : "s"} in list).`;
  }
}

async function init() {
  try {
    const resp = await api.runtime.sendMessage({
      type: "GET_STATUS",
      force: true,
    });
    if (resp?.ok) {
      tokenInput.value = resp.config.pairingToken || "";
      endpointInput.value =
        resp.config.endpointUrl || "http://127.0.0.1:47821";
      renderStatus(resp.check);
    }
  } catch {
    badgeEl.textContent = "Error";
    statusBox.textContent = "Could not communicate with extension worker.";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  badgeEl.textContent = "Connecting…";
  const resp = await api.runtime.sendMessage({
    type: "SAVE_CONFIG",
    endpointUrl: endpointInput.value,
    pairingToken: tokenInput.value,
  });
  if (resp?.ok) {
    renderStatus(resp.check);
  }
});

void init();
