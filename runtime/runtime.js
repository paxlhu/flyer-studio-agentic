// Minimal browser runtime for the Open Agentic Web MVP profile.
// Loads agent-manifest.json + the resolved network JSON, validates them,
// offers the site actions to the model as website_* tools, and runs the
// front agent in the visitor's browser with the visitor's own LLM key
// (BYOK, OpenAI-compatible endpoint such as Mozilla Otari / OpenRouter).
// With no key it runs a deterministic demo mode so judges can still see
// the full flow. Written for this entry; not the official nsdeploy runtime.
export async function loadSite(base = ".") {
  const manifest = await (await fetch(`${base}/agent-manifest.json`)).json();
  const net = manifest.networks[0];
  const network = await (await fetch(`${base}/${net.hocon.replace("./", "")}`)).json();
  validate(manifest, network);
  return { manifest, network, front: net.front_man };
}
export function validate(manifest, network) {
  const errs = [];
  if (!manifest.networks?.length) errs.push("manifest has no networks");
  const names = (network.tools || []).map((t) => t.name);
  if (new Set(names).size !== names.length) errs.push("duplicate agent names");
  const front = manifest.networks?.[0]?.front_man;
  if (!names.includes(front)) errs.push(`front agent ${front} not in network`);
  for (const t of network.tools || [])
    for (const ref of t.tools || [])
      if (!ref.startsWith("website_") && !ref.startsWith("http") && !names.includes(ref))
        errs.push(`agent ${t.name} references unknown tool ${ref}`);
  if (errs.length) throw new Error("Invalid agent site: " + errs.join("; "));
  return true;
}
const toolSchemas = (actions) => actions.map((a) => ({
  type: "function",
  function: { name: "website_" + a.name, description: a.purpose, parameters: a.parameters },
}));
export class AgentRuntime {
  constructor({ network, front, actions, confirmIrreversible, onEvent }) {
    this.network = network; this.actions = actions;
    this.agent = network.tools.find((t) => t.name === front);
    this.confirm = confirmIrreversible; this.onEvent = onEvent || (() => {});
    this.history = [];
  }
  systemPrompt() {
    let s = this.agent.instructions || "";
    const rs = this.network.commondefs?.replacement_strings || {};
    for (const [k, v] of Object.entries(rs)) s = s.split(`{${k}}`).join(v);
    return s;
  }
  async runAction(name, args) {
    const a = this.actions.find((x) => "website_" + x.name === name);
    if (!a) return { ok: false, reason: `Unknown tool ${name}` };
    if (a.effect === "irreversible" && this.confirm) {
      const yes = await this.confirm(a, args);
      if (!yes) return { ok: false, status: "cancelled", reason: "Visitor declined; nothing happened." };
    }
    this.onEvent({ type: "action", name: a.name, args });
    try { return a.handler(args || {}); }
    catch (e) { return { ok: false, status: "unknown", reason: String(e) }; }
  }
  async chat(userText, llm) { // llm: {baseUrl, apiKey, model} or null for demo mode
    if (!llm?.apiKey) return this.demoChat(userText);
    this.history.push({ role: "user", content: userText });
    const messages = [{ role: "system", content: this.systemPrompt() }, ...this.history];
    for (let step = 0; step < (this.network.max_steps || 12); step++) {
      const res = await fetch(`${llm.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${llm.apiKey}` },
        body: JSON.stringify({ model: llm.model, messages, tools: toolSchemas(this.actions) }),
      });
      if (!res.ok) throw new Error(`LLM provider returned ${res.status}. Check your key, model and provider URL.`);
      const msg = (await res.json()).choices[0].message;
      messages.push(msg);
      if (!msg.tool_calls?.length) {
        this.history.push({ role: "assistant", content: msg.content || "" });
        return msg.content || "";
      }
      for (const call of msg.tool_calls) {
        let args = {}; try { args = JSON.parse(call.function.arguments || "{}"); } catch {}
        const result = await this.runAction(call.function.name, args);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    return "I hit the step limit for this request. Please try a shorter request.";
  }
  // Deterministic demo mode: same actions, no model. Keyword-routed so the
  // whole brief -> draft -> revise -> quote -> print handoff flow is visible.
  async demoChat(text) {
    const t = text.toLowerCase();
    const state = await this.runAction("website_get_studio_state", {});
    if (/(print|order|send it|下单|印刷)/.test(t) && state.draft) {
      const copies = Number((t.match(/(\d{3,5})\s*(copies|张|份)?/) || [])[1]) || 500;
      const q = await this.runAction("website_quote_print", { copies, size: "A5", sides: 2 });
      const r = await this.runAction("website_place_print_order",
        { copies, size: "A5", sides: 2, customer_name: "Demo visitor" });
      return r.ok ? `Sent to the Neighborhood Print Shop agent. ${r.confirmation}`
                  : `The print shop could not take it: ${r.reason}`;
    }
    if (/(how much|quote|多少钱|报价)/.test(t)) {
      const copies = Number((t.match(/(\d{3,5})/) || [])[1]) || 500;
      const q = await this.runAction("website_quote_print", { copies, size: "A5", sides: 2 });
      return q.ok ? `${q.copies} copies, ${q.size}, double-sided: $${q.total_usd} total ($${q.unit_price_usd}/copy + $${q.setup_fee_usd} setup), ready in ${q.turnaround}. Say "send it to print" and I will hand it to the print shop.`
                  : q.reason;
    }
    if (/(bigger|red|green|blue|black|palette|改|大一点|红色)/.test(t) && state.draft) {
      const palette = /green|绿/.test(t) ? "fresh_green" : /blue|蓝/.test(t) ? "ocean_blue"
        : /black|黑/.test(t) ? "bold_black" : "warm_red";
      const r = await this.runAction("website_revise_flyer",
        { palette, headline_scale: /bigger|大/.test(t) ? 1.3 : undefined });
      return r.ok ? `Done — palette is now ${palette.replace("_", " ")}${/bigger|大/.test(t) ? " and the headline is bigger" : ""}. Want a print quote?` : r.reason;
    }
    if (/(logo|trademark|商标)/.test(t))
      return "I can't design logos or register trademarks here. What I can do: turn your offer into a ready-to-print flyer. Tell me your shop and the deal.";
    // Default: treat as a brief and draft.
    const shop = (text.match(/(?:called|named)\s*"?([A-Z][\w' ]{1,30})"?/) || [])[1]
      || (/(noodle|ramen)/.test(t) ? "Golden Noodle House" : /bakery|bread/.test(t) ? "Morning Crumb Bakery"
      : /coffee|cafe/.test(t) ? "Corner Coffee" : /salon|hair/.test(t) ? "Sunny Hair Salon" : "My Little Shop");
    const headline = /half price|50%/.test(t) ? "Opening week: first bowl half price!"
      : /opening|open/.test(t) ? "Grand opening — come say hello!"
      : /sale|discount|off/.test(t) ? "This week only: special offer inside!"
      : "Fresh, local, and made with care";
    const r = await this.runAction("website_draft_flyer", {
      shop_name: shop.trim(), headline,
      subline: "A neighborhood favorite, now open near you",
      details: "Open daily 9:00-21:00 · 12 Main Street · Walk-ins welcome",
      palette: "warm_red",
    });
    return r.ok ? `Draft ready for ${shop.trim()} — see the preview. Ask me to change colors or wording, or say "how much for 500 copies?" (Demo mode: add your own LLM key in AI model settings for free-form chat.)`
                : r.reason;
  }
}
