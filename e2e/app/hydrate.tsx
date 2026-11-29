// Hydrates the server's markup in hydrate.html, and records what React
// reports along the way for the test to read: hydration mismatches
// (recoverable errors) and console errors.
import { StrictMode, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import "../../src/styles/dimensional.css";
import "./fixture.css";
import { SsrApp } from "./ssr-app";

type Report = { errors: string[]; hydrated: boolean; serverHtml: number };
const report: Report = { errors: [], hydrated: false, serverHtml: document.getElementById("app")!.innerHTML.length };
(window as unknown as { __hydration: Report }).__hydration = report;
const consoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  report.errors.push(args.map(String).join(" "));
  consoleError(...args);
};

function Hydrated() {
  useEffect(() => {
    report.hydrated = true;
  }, []);
  return null;
}

document.documentElement.dataset.host = "hydrate";
hydrateRoot(
  document.getElementById("app")!,
  <StrictMode>
    <SsrApp />
    <Hydrated />
  </StrictMode>,
  { onRecoverableError: (e) => report.errors.push(`recoverable: ${String(e)}`) },
);
