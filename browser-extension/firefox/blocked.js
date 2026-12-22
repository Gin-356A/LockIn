const params = new URLSearchParams(window.location.search);
const site = params.get("site") || "This site";
const task = params.get("task") || "your focus session";
const left = Number(params.get("left") || 0);

const headline = document.getElementById("headline");
const meta = document.getElementById("session-meta");
const closeBtn = document.getElementById("close-btn");

headline.textContent = `${site} is paused`;
const mins = Math.max(1, Math.ceil(left / 60));
meta.textContent = left > 0
  ? `Working on: ${task} · ~${mins} min remaining`
  : `Working on: ${task}`;

closeBtn.addEventListener("click", () => {
  window.close();
});
