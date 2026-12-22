// Site actions: the page's own operations, registered for the agent runtime.
// Each action declares name, purpose, JSON Schema, effect, and handler.
// Handlers refuse bad input with {ok:false, reason} and change nothing.
export const PALETTES = {
  warm_red: { label: "Warm red", bg: "#fff6ec", ink: "#3a1c10", accent: "#b23a1d", band: "#f6c453" },
  fresh_green: { label: "Fresh green", bg: "#f2fbf3", ink: "#14301c", accent: "#1e7a46", band: "#bfe8c9" },
  ocean_blue: { label: "Ocean blue", bg: "#eef6ff", ink: "#12283d", accent: "#1d4e6b", band: "#a9d3f5" },
  bold_black: { label: "Bold black", bg: "#171717", ink: "#f5f0e6", accent: "#f6c453", band: "#333333" },
  plum_pink: { label: "Plum pink", bg: "#fdf0f5", ink: "#3d1226", accent: "#b01e5a", band: "#f7b8d0" },
  citrus: { label: "Citrus", bg: "#fffbe8", ink: "#3a2c07", accent: "#e07b00", band: "#ffe08a" },
};
export const TEMPLATES = {
  classic: { label: "Classic", desc: "Centered, band top & bottom" },
  bold_sale: { label: "Bold sale", desc: "Huge headline, price-badge feel" },
  minimal: { label: "Minimal", desc: "Lots of white space, thin rules" },
  festival: { label: "Festival", desc: "Confetti dots, playful tilt" },
};
export const FONTS = {
  sans: { label: "Modern sans", stack: "system-ui,-apple-system,'Segoe UI',sans-serif" },
  serif: { label: "Elegant serif", stack: "Georgia,'Times New Roman',serif" },
  rounded: { label: "Rounded", stack: "'Arial Rounded MT Bold','Hiragino Maru Gothic ProN',system-ui,sans-serif" },
  mono: { label: "Typewriter", stack: "'Courier New',ui-monospace,monospace" },
};
export const PRICE = { // demo print price list, USD
  base: { A6: 0.06, A5: 0.09, A4: 0.15 },
  doubleSideFactor: 1.6, setupFee: 6, rushFee: 12,
};
const money = (n) => Math.round(n * 100) / 100;
export function quote({ copies = 500, size = "A5", sides = 2, rush = false } = {}) {
  copies = Math.round(Number(copies));
  if (!PRICE.base[size]) return { ok: false, reason: "Size must be A6, A5 or A4." };
  if (![1, 2].includes(Number(sides))) return { ok: false, reason: "Sides must be 1 or 2." };
  if (!(copies >= 100 && copies <= 20000)) return { ok: false, reason: "Copies must be between 100 and 20000." };
  const unit = PRICE.base[size] * (Number(sides) === 2 ? PRICE.doubleSideFactor : 1);
  const printSubtotal = money(unit * copies);
  const rushFee = rush ? PRICE.rushFee : 0;
  const total = money(printSubtotal + PRICE.setupFee + rushFee);
  return { ok: true, copies, size, sides: Number(sides), rush: !!rush,
    unit_price_usd: Math.round(unit * 1000) / 1000, setup_fee_usd: PRICE.setupFee,
    print_subtotal_usd: printSubtotal, rush_fee_usd: rushFee,
    breakdown: [
      { label: `Printing ${copies} × ${size} ${Number(sides) === 2 ? "double" : "single"}-sided @ $${(Math.round(unit * 1000) / 1000).toFixed(3)}`, amount_usd: printSubtotal },
      { label: "Setup & proof", amount_usd: PRICE.setupFee },
      ...(rush ? [{ label: "Rush (next day)", amount_usd: rushFee }] : []),
    ],
    total_usd: total, turnaround: rush ? "next day" : "2-3 business days" };
}
export function makeActions(page) {
  return [
    { name: "get_studio_state", effect: "read",
      purpose: "Read the current flyer draft, template, palette, font, quote and order state shown on the page.",
      parameters: { type: "object", properties: {} },
      handler: () => ({ ok: true, ...page.state() }) },
    { name: "draft_flyer", effect: "write",
      purpose: "Create a flyer draft from a brief: shop name, headline offer, details, template, palette, font.",
      parameters: { type: "object", properties: {
        shop_name: { type: "string" }, headline: { type: "string" },
        subline: { type: "string" }, details: { type: "string" },
        template: { type: "string", enum: Object.keys(TEMPLATES) },
        font: { type: "string", enum: Object.keys(FONTS) },
        palette: { type: "string", enum: Object.keys(PALETTES) } },
        required: ["shop_name", "headline"] },
      handler: (a) => page.draft(a) },
    { name: "revise_flyer", effect: "write",
      purpose: "Revise the current draft: headline, subline, details, template, palette, font, headline size. Previous versions are kept for before/after comparison.",
      parameters: { type: "object", properties: {
        headline: { type: "string" }, subline: { type: "string" },
        details: { type: "string" },
        template: { type: "string", enum: Object.keys(TEMPLATES) },
        font: { type: "string", enum: Object.keys(FONTS) },
        palette: { type: "string", enum: Object.keys(PALETTES) },
        headline_scale: { type: "number", minimum: 0.7, maximum: 1.6 } } },
      handler: (a) => page.revise(a) },
    { name: "quote_print", effect: "read",
      purpose: "Quote printing from the studio price list. Returns itemized breakdown, unit price, total and turnaround.",
      parameters: { type: "object", properties: {
        copies: { type: "integer" }, size: { type: "string", enum: ["A6", "A5", "A4"] },
        sides: { type: "integer", enum: [1, 2] }, rush: { type: "boolean" } } },
      handler: (a) => { const q = quote(a); if (q.ok) page.setQuote(q); return q; } },
    { name: "place_print_order", effect: "irreversible",
      purpose: "Hand the confirmed job to the partner Neighborhood Print Shop agent. Demo only: no payment, nothing is really printed. Call only after the visitor confirms copies, size, sides and total.",
      parameters: { type: "object", properties: {
        copies: { type: "integer" }, size: { type: "string", enum: ["A6", "A5", "A4"] },
        sides: { type: "integer", enum: [1, 2] }, rush: { type: "boolean" },
        customer_name: { type: "string" } }, required: ["customer_name"] },
      handler: (a) => page.placeOrder(a) },
  ];
}
