import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { createTauriBackend, type BackendClient } from "./lib/backend";
import { isTauriRuntime } from "./lib/tauri";

async function resolveRuntimeBackend(): Promise<BackendClient> {
  if (isTauriRuntime()) {
    return createTauriBackend();
  }

  const { FakeBackend, createDemoSeed } = await import("./test/fakeBackend");
  const params = new URLSearchParams(window.location.search);
  const seed = params.get("e2e") === "empty" ? {} : createDemoSeed();
  const fake = new FakeBackend(seed);
  fake.autoTickInBrowser = true;
  (window as unknown as { __LOCKIN_BACKEND__?: unknown }).__LOCKIN_BACKEND__ =
    fake;
  return fake;
}

void resolveRuntimeBackend().then((backend) => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App backend={backend} />
    </React.StrictMode>
  );
});
