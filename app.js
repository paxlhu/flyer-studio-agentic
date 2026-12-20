import { PALETTES, quote, makeActions } from "./site-actions.js";
import { loadSite, AgentRuntime } from "./runtime/runtime.js";

const $ = (s) => document.querySelector(s);
let draft = null, lastQuote = null, order = null, version = 0;

const page = {
  state: () => ({ draft, quote: lastQuote, order, version,
    palettes: Object.keys(PALETTES), sizes: ["A6", "A5", "A4"] }),
  draft(a) {
    if (!a.shop_name || !a.headline) return { ok: false, reason: "I need the shop name and the headline offer." };
    draft = { shop_name: a.shop_name, headline: a.headline,
      subline: a.subline || "", details: a.details || "",
      palette: PALETTES[a.palette] ? a.palette : "warm_red", headline_scale: 1 };
    version++; render(); return { ok: true, draft };
  },
  revise(a) {
    if (!draft) return { ok: false, reason: "No draft yet. Tell me about your shop first." };
    for (const k of ["headline", "subline", "details"]) if (a[k]) draft[k] = a[k];
    if (a.palette && PALETTES[a.palette]) draft.palette = a.palette;
    if (a.headline_scale) draft.headline_scale = Math.min(1.6, Math.max(0.7, a.headline_scale));
    version++; render(); return { ok: true, draft };
  },
  setQuote(q) { lastQuote = q; renderQuote(); },
  placeOrder(a) {
    if (!draft) return { ok: false, reason: "No flyer draft to print yet." };
    const q = quote(a); if (!q.ok) return q;
    order = { id: "DEMO-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
      partner: "Neighborhood Print Shop", customer: a.customer_name, ...q };
    renderQuote();
    return { ok: true, order, confirmation:
      `Order ${order.id}: ${q.copies} × ${q.size} flyers for ${draft.shop_name}, $${q.total_usd}, ready in ${q.turnaround}. Demo handoff — no payment taken, nothing really printed.` };
  },
};
function render() {
  const el = $("#flyer");
  if (!draft) { el.innerHTML = "<p class='empty'>Your flyer preview will appear here.<br>Tell the assistant about your shop →</p>"; return; }
  const p = PALETTES[draft.palette];
  el.style.background = p.bg; el.style.color = p.ink;
  el.innerHTML = `<div class="band" style="background:${p.band}"></div>
    <div class="shop" style="color:${p.accent}">${esc(draft.shop_name)}</div>
    <div class="headline" style="font-size:${2.1 * draft.headline_scale}rem">${esc(draft.headline)}</div>
    <div class="subline">${esc(draft.subline)}</div>
    <div class="details">${esc(draft.details)}</div>
    <div class="band" style="background:${p.accent}"></div>`;
}
function renderQuote() {
  $("#quote").innerHTML = order
    ? `<strong>Print shop confirmed (demo)</strong><br>Order ${order.id} · ${order.copies} × ${order.size} · $${order.total_usd} · ready in ${order.turnaround}`
    : lastQuote
    ? `<strong>Quote</strong><br>${lastQuote.copies} × ${lastQuote.size}, ${lastQuote.sides === 2 ? "double" : "single"}-sided · $${lastQuote.total_usd} total · ready in ${lastQuote.turnaround}`
    : "No quote yet — ask “How much for 500 copies?”";
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function say(who, text) {
  const d = document.createElement("div"); d.className = "msg " + who; d.textContent = text;
  $("#chat").appendChild(d); $("#chat").scrollTop = 1e9;
}
let runtime = null;
async function boot() {
  render(); renderQuote();
  try {
    const { network, front } = await loadSite(".");
    runtime = new AgentRuntime({ network, front, actions: makeActions(page),
      confirmIrreversible: (a, args) => Promise.resolve(confirm(
        `Send this job to the Neighborhood Print Shop agent?\n${args.copies || 500} copies, ${args.size || "A5"}, ${args.sides === 1 ? "single" : "double"}-sided.\nDemo only — no payment, nothing is really printed.`)),
      onEvent: (e) => say("tool", `⚙ website_${e.name}`) });
    say("agent", "Hi! I turn a plain-words brief into a ready-to-print flyer. Try: “I run a noodle shop opening next Friday. Make a flyer: first bowl half price.”");
  } catch (e) { say("agent", "Assistant failed to load (" + e.message + "). The page still works — use the buttons below."); }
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
