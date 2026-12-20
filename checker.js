// Community tool: check whether an agentic website publishes the files the
// Open Agentic Web MVP profile requires. Pure browser fetch; the target site
// needs CORS on its public files (as the spec requires) for cross-origin checks.
export async function checkSite(baseUrl, fetchFn = fetch) {
  const base = baseUrl.replace(/\/$/, "");
  const results = [];
  const get = async (path) => {
    try { const r = await fetchFn(base + path); return r.ok ? r : null; }
    catch { return null; }
  };
  const add = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  let manifest = null;
  const mRes = await get("/agent-manifest.json");
  if (mRes) { try { manifest = await mRes.json(); } catch {} }
  add("agent-manifest.json is public JSON", manifest, manifest ? "parsed OK" : "missing, invalid JSON, or blocked by CORS");
  const net = manifest?.networks?.[0];
  add("manifest lists a network with a front agent", net?.name && net?.front_man,
      net ? `${net.name} / front: ${net.front_man}` : "no networks[0].name/front_man");
  let network = null;
  if (net?.hocon) {
    const nRes = await get("/" + net.hocon.replace(/^\.\//, ""));
    if (nRes) { try { network = await nRes.json(); } catch {} }
  }
  add("resolved network definition is public JSON", network,
      network ? `${(network.tools || []).length} agent(s)` : "network file missing or invalid");
  const names = (network?.tools || []).map((t) => t.name);
  add("front agent exists in network", net && names.includes(net.front_man), names.join(", ") || "none");
  add("sample queries published", (net?.sample_queries || network?.metadata?.sample_queries || []).length >= 3,
      `${(net?.sample_queries || []).length} in manifest`);
  add("BYOK / LLM router declared", manifest?.llm_router?.base_url, manifest?.llm_router?.base_url || "not declared");
  add("site actions declared", (manifest?.actions?.agentTools || []).length > 0,
      (manifest?.actions?.agentTools || []).join(", ") || "none");
  add("peer policy declared", manifest?.peer_policy?.mode, manifest?.peer_policy?.mode || "not declared");
  add(".well-known discovery file", await get("/.well-known/nsdeploy.json"), "nsdeploy.json");
  add("action bridge page", await get("/bridge/action-bridge.html"), "bridge/action-bridge.html");
  const passed = results.filter((r) => r.ok).length;
  return { base, passed, total: results.length, score: Math.round(100 * passed / results.length), results };
}
if (typeof document !== "undefined") {
  const $ = (s) => document.querySelector(s);
  $("#check").onclick = async () => {
    const url = $("#url").value.trim() || location.href.replace(/checker\.html.*$/, "");
    $("#out").textContent = "Checking " + url + " …";
    const r = await checkSite(url);
    $("#out").innerHTML = `<h3>Score: ${r.score}/100 (${r.passed}/${r.total})</h3>` +
      r.results.map((x) => `<div>${x.ok ? "✅" : "❌"} <strong>${x.name}</strong> — ${x.detail}</div>`).join("");
  };
}
