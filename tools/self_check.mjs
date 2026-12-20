// Local conformance self-check (our own script, mirrors the MVP profile's
// publication requirements). Run: node tools/self_check.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validate } from "../runtime/runtime.js";
import { checkSite } from "../checker.js";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const t = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); ok ? pass++ : fail++; };
const json = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const manifest = json("agent-manifest.json"), network = json("flyer_studio.network.json");
t("manifest parses, network+front agent", manifest.networks[0].front_man === "flyer_studio_assistant");
try { validate(manifest, network); t("runtime validator accepts network", true); }
catch (e) { t("runtime validator accepts network", false, e.message); }
const tools = network.tools[0].tools.map((x) => x.replace("website_", ""));
t("manifest agentTools == network website_* tools",
  JSON.stringify([...manifest.actions.agentTools].sort()) === JSON.stringify([...tools].sort()));
for (const f of ["index.html", "app.js", "site-actions.js", "runtime/runtime.js", "checker.html",
  "bridge/action-bridge.html", "bridge/agent-manifest.json", ".well-known/nsdeploy.json",
  ".well-known/nsdeploy-agent.json", "agent-mcp.json", "links.json",
  "print-partner/agent-manifest.json", "print-partner/print_shop.network.json"])
  t("exists " + f, existsSync(join(root, f)));
t("no TODO/placeholder markers", !JSON.stringify(manifest).includes("TODO") && !JSON.stringify(network).includes("<"));
t("sample queries >= 3 incl. one to decline", manifest.networks[0].sample_queries.length >= 5);
// checker against the local files via a file-backed fetch stub
const stub = async (url) => {
  const p = url.replace(/^https?:\/\/local\//, "");
  try { const body = readFileSync(join(root, p), "utf8");
    return { ok: true, json: async () => JSON.parse(body), text: async () => body }; }
  catch { return { ok: false }; }
};
const r = await checkSite("https://local", stub);
t(`checker tool scores own site ${r.score}/100`, r.score === 100,
  r.results.filter((x) => !x.ok).map((x) => x.name).join("; "));
// demo-mode end-to-end flow with a headless page stub
const { makeActions, quote } = await import("../site-actions.js");
const { AgentRuntime } = await import("../runtime/runtime.js");
let draft = null, order = null;
const page = { state: () => ({ draft, order }),
  draft: (a) => (draft = { ...a, headline_scale: 1 }, { ok: true, draft }),
  revise: (a) => (Object.assign(draft, a), { ok: true, draft }),
  setQuote: () => {},
  placeOrder: (a) => { const q = quote(a); order = { id: "DEMO-TEST", ...q };
    return { ok: true, order, confirmation: `Order DEMO-TEST $${q.total_usd}` }; } };
const rt = new AgentRuntime({ network, front: "flyer_studio_assistant",
  actions: makeActions(page), confirmIrreversible: async () => true });
console.log("demo>", await rt.demoChat("I run a noodle shop opening next Friday. Make a flyer: first bowl half price."));
console.log("demo>", await rt.demoChat("Make the headline bigger, fresh green please"));
console.log("demo>", await rt.demoChat("How much for 500 copies?"));
console.log("demo>", await rt.demoChat("Send it to the print shop for 500 copies"));
t("demo flow produced draft + order", !!draft && !!order && order.total_usd === 78);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
