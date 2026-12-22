import { PALETTES, TEMPLATES, FONTS, quote, makeActions } from "./site-actions.js";
import { loadSite, AgentRuntime } from "./runtime/runtime.js";

const $ = (s) => document.querySelector(s);
let draft = null, lastQuote = null, order = null, version = 0;
let history = []; // every draft version, for before/after compare
const DEFAULTS = { template: "classic", palette: "ocean_blue", font: "sans", headline_scale: 1 };

const page = {
  state: () => ({ draft, quote: lastQuote, order, version,
    templates: Object.keys(TEMPLATES), palettes: Object.keys(PALETTES),
    fonts: Object.keys(FONTS), sizes: ["A6", "A5", "A4"],
    versions_kept: history.length }),
  draft(a) {
    if (!a.shop_name || !a.headline) return { ok: false, reason: "I need the shop name and the headline offer." };
    draft = { shop_name: a.shop_name, headline: a.headline,
      subline: a.subline || "", details: a.details || "",
      template: TEMPLATES[a.template] ? a.template : DEFAULTS.template,
      palette: PALETTES[a.palette] ? a.palette : DEFAULTS.palette,
      font: FONTS[a.font] ? a.font : DEFAULTS.font,
      headline_scale: 1 };
    commit(); return { ok: true, draft };
  },
  revise(a) {
    if (!draft) return { ok: false, reason: "No draft yet. Tell me about your shop first." };
    for (const k of ["headline", "subline", "details"]) if (a[k]) draft[k] = a[k];
    if (a.palette && PALETTES[a.palette]) draft.palette = a.palette;
    if (a.template && TEMPLATES[a.template]) draft.template = a.template;
    if (a.font && FONTS[a.font]) draft.font = a.font;
    if (a.headline_scale) draft.headline_scale = Math.min(1.6, Math.max(0.7, a.headline_scale));
    commit(); return { ok: true, draft, version };
  },
  setQuote(q) { lastQuote = q; syncQuoteControls(q); renderQuote(); },
  placeOrder(a) {
    if (!draft) return { ok: false, reason: "No flyer draft to print yet." };
    const q = quote(a); if (!q.ok) return q;
    order = { id: "DEMO-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
      partner: "Neighborhood Print Shop", customer: a.customer_name, ...q };
    lastQuote = q; renderQuote();
    return { ok: true, order, confirmation:
      `Order ${order.id}: ${q.copies} × ${q.size} flyers for ${draft.shop_name}, $${q.total_usd}, ready in ${q.turnaround}. Demo handoff — no payment taken, nothing really printed.` };
  },
};
function commit() {
  version++;
  history.push({ version, at: new Date().toLocaleTimeString(), draft: { ...draft } });
  if (history.length > 12) history.shift();
  render(); renderCompare(); syncControls();
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function flyerHTML(d, mini = false) {
  const p = PALETTES[d.palette] || PALETTES.warm_red;
  const font = (FONTS[d.font] || FONTS.sans).stack;
  const hs = (mini ? 1.05 : 2.1) * (d.headline_scale || 1) * (d.template === "bold_sale" ? 1.25 : 1);
  const deco = {
    classic: `<div class="band" style="background:${p.band}"></div>`,
    bold_sale: `<div class="badge" style="background:${p.accent};color:${p.bg}">SALE</div>`,
    minimal: `<div class="rule" style="background:${p.accent}"></div>`,
    festival: `<div class="confetti" aria-hidden="true">${"●▲■●▲■●▲■".split("").map((c, i) =>
      `<span style="color:${[p.accent, p.band, p.ink][i % 3]}">${c}</span>`).join("")}</div>`,
  }[d.template] || "";
  const foot = d.template === "classic"
    ? `<div class="band" style="background:${p.accent}"></div>`
    : d.template === "minimal" ? `<div class="rule" style="background:${p.accent}"></div>` : deco;
  return `<div class="flyer-inner tpl-${d.template}" style="background:${p.bg};color:${p.ink};font-family:${font}">
    ${deco}
    <div class="shop" style="color:${p.accent}">${esc(d.shop_name)}</div>
    <div class="headline" style="font-size:${hs}rem">${esc(d.headline)}</div>
    <div class="subline">${esc(d.subline)}</div>
    <div class="details">${esc(d.details)}</div>
    ${foot}</div>`;
}
function render() {
  const el = $("#flyer");
  if (!draft) {
    el.innerHTML = "<p class='empty'>Your flyer preview will appear here.<br>Tell the assistant about your shop, or type in the design studio below →</p>";
    return;
  }
  el.innerHTML = flyerHTML(draft);
}
function renderQuote() {
  const el = $("#quote");
  if (!lastQuote && !order) { el.innerHTML = "No quote yet — adjust the controls above or ask “How much for 500 copies?”"; return; }
  const q = order || lastQuote;
  const rows = (q.breakdown || []).map((r) =>
    `<tr><td>${esc(r.label)}</td><td class="amt">$${r.amount_usd.toFixed(2)}</td></tr>`).join("");
  el.innerHTML = `${order ? `<strong>✅ Print shop confirmed (demo)</strong><br>Order ${order.id}<br>` : "<strong>Quote breakdown</strong><br>"}
    <table class="breakdown">${rows}
    <tr class="total"><td>Total (${q.copies} × ${q.size}, ${q.sides === 2 ? "double" : "single"}-sided${q.rush ? ", rush" : ""})</td>
    <td class="amt">$${q.total_usd.toFixed(2)}</td></tr></table>
    <span class="hint">Unit $${q.unit_price_usd.toFixed(3)} · ready in ${q.turnaround} · demo price list, no payment taken.</span>`;
}
function renderCompare() {
  const el = $("#compare");
  if (history.length < 2) {
    el.innerHTML = history.length
      ? `<p class="hint">Version ${history[0].version} saved (${esc(history[0].at)}). Make a revision to compare before/after.</p>`
      : `<p class="hint">Revise the design (or ask the assistant) and every version is kept here for before/after comparison.</p>`;
    return;
  }
  const prev = history[history.length - 2], cur = history[history.length - 1];
  const label = (h) => `v${h.version} · ${TEMPLATES[h.draft.template]?.label || h.draft.template} · ${PALETTES[h.draft.palette]?.label || h.draft.palette} · ${FONTS[h.draft.font]?.label || h.draft.font}`;
  el.innerHTML = `<div class="compare-grid">
    <figure><div class="mini">${flyerHTML(prev.draft, true)}</div>
      <figcaption>Before — ${esc(label(prev))}<br><button data-restore="${prev.version}">Restore this version</button></figcaption></figure>
    <figure><div class="mini">${flyerHTML(cur.draft, true)}</div>
      <figcaption>After — ${esc(label(cur))}</figcaption></figure></div>
    <p class="hint">${history.length} version(s) kept this session.</p>`;
  el.querySelectorAll("[data-restore]").forEach((b) => b.onclick = () => {
    const h = history.find((x) => x.version === Number(b.dataset.restore));
    if (h) { draft = { ...h.draft }; commit(); say("tool", `↩ restored v${h.version} as v${version}`); }
  });
}
// ---- design studio controls (same state the agent actions use) ----
function chips(el, items, get, set) {
  el.innerHTML = "";
  for (const [key, v] of Object.entries(items)) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = v.label; b.title = v.desc || v.label;
    if (v.accent) b.innerHTML = `<span class="swatch" style="background:${v.accent}"></span>${esc(v.label)}`;
    b.className = "chip" + (get() === key ? " on" : "");
    b.onclick = () => { ensureDraft(); set(key); commit(); };
    el.appendChild(b);
  }
}
function ensureDraft() {
  if (!draft) draft = { shop_name: $("#f-shop").value || "Your Shop",
    headline: $("#f-headline").value || "Your offer here!",
    subline: $("#f-subline").value, details: $("#f-details").value, ...DEFAULTS };
}
function syncControls() {
  if (!draft) return;
  $("#f-shop").value = draft.shop_name; $("#f-headline").value = draft.headline;
  $("#f-subline").value = draft.subline; $("#f-details").value = draft.details;
  $("#scale").value = draft.headline_scale;
  chips($("#templates"), TEMPLATES, () => draft?.template, (k) => draft.template = k);
  chips($("#palettes"), PALETTES, () => draft?.palette, (k) => draft.palette = k);
  chips($("#fonts"), FONTS, () => draft?.font, (k) => draft.font = k);
}
function syncQuoteControls(q) {
  $("#q-copies").value = q.copies; $("#q-size").value = q.size;
  $("#q-sides").value = String(q.sides); $("#q-rush").checked = !!q.rush;
}
for (const [id, key] of [["#f-shop", "shop_name"], ["#f-headline", "headline"],
    ["#f-subline", "subline"], ["#f-details", "details"]]) {
  $(id).addEventListener("input", (e) => {
    ensureDraft(); draft[key] = e.target.value; render(); // live, no version spam
  });
  $(id).addEventListener("change", () => { if (draft) commit(); });
}
$("#scale").addEventListener("input", (e) => {
  ensureDraft(); draft.headline_scale = Number(e.target.value); render();
});
$("#scale").addEventListener("change", () => { if (draft) commit(); });
for (const id of ["#q-copies", "#q-size", "#q-sides", "#q-rush"]) {
  $(id).addEventListener("input", () => {
    const q = quote({ copies: Number($("#q-copies").value), size: $("#q-size").value,
      sides: Number($("#q-sides").value), rush: $("#q-rush").checked });
    if (q.ok) { lastQuote = q; order = null; renderQuote(); }
    else $("#quote").innerHTML = "⚠ " + esc(q.reason);
  });
}
function say(who, text) {
  const d = document.createElement("div"); d.className = "msg " + who; d.textContent = text;
  $("#chat").appendChild(d); $("#chat").scrollTop = 1e9;
}
let runtime = null;
async function boot() {
  draft = { shop_name: "Ah-Mei Noodles", headline: "Opening week: first bowl half price!",
    subline: "Hand-pulled noodles, made fresh daily", details: "12 Market Street · Open 9am–9pm", ...DEFAULTS };
  commit();
  renderQuote(); renderCompare();
  chips($("#templates"), TEMPLATES, () => draft?.template, (k) => draft.template = k);
  chips($("#palettes"), PALETTES, () => draft?.palette, (k) => draft.palette = k);
  chips($("#fonts"), FONTS, () => draft?.font, (k) => draft.font = k);
  try {
    const { network, front } = await loadSite(".");
    runtime = new AgentRuntime({ network, front, actions: makeActions(page),
      confirmIrreversible: (a, args) => Promise.resolve(confirm(
        `Send this job to the Neighborhood Print Shop agent?\n${args.copies || 500} copies, ${args.size || "A5"}, ${args.sides === 1 ? "single" : "double"}-sided.\nDemo only — no payment, nothing is really printed.`)),
      onEvent: (e) => say("tool", `⚙ website_${e.name}`) });
    say("agent", "Hi! I turn a plain-words brief into a ready-to-print flyer. Try: “I run a noodle shop opening next Friday. Make a flyer: first bowl half price.” Then tweak template, palette and font in the design studio — or just ask me.");
  } catch (e) { say("agent", "Assistant failed to load (" + e.message + "). The page still works — use the design studio and buttons."); }
}
function llmSettings() {
  const apiKey = $("#apiKey").value.trim();
  if (!apiKey) return null;
  return { apiKey, baseUrl: $("#baseUrl").value.trim() || "https://api.otari.ai/api/v1",
           model: $("#model").value.trim() || "alibaba/qwen3.8-flash" };
}
$("#send").onclick = async () => {
  const text = $("#input").value.trim(); if (!text || !runtime) return;
  $("#input").value = ""; say("user", text);
  try { say("agent", await runtime.chat(text, llmSettings())); }
  catch (e) { say("agent", "⚠ " + e.message + " Falling back to demo mode."); say("agent", await runtime.demoChat(text)); }
};
$("#input").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#send").click(); });
document.querySelectorAll("[data-sample]").forEach((b) => b.onclick = () => { $("#input").value = b.dataset.sample; $("#send").click(); });
boot();
