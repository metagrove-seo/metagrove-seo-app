// Builds meta title, meta description and image alt text from the product's own data.
// Never invents claims (shipping, returns, materials) the merchant did not write.
// Uses an LLM when ANTHROPIC_API_KEY is set, otherwise this deterministic template.

const HAS_LLM_KEY = Boolean(process.env.ANTHROPIC_API_KEY);

// Cuts at a word boundary, counting characters (not UTF-16 halves).
function truncate(str, max) {
  const chars = Array.from(str);
  if (chars.length <= max) return str;
  const cut = chars.slice(0, max - 1).join("");
  const space = cut.lastIndexOf(" ");
  return (space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "") + "…";
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plainText(html) {
  return (html || "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|li|h[1-6]|div)>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e) => {
      if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function templateSeo(product) {
  const title = (product.title || "Product").trim();
  const type = product.productType || "";
  const vendor = product.vendor || "";
  const tags = product.tags || [];
  const text = plainText(product.descriptionHtml);

  const withVendor = vendor && !title.toLowerCase().includes(vendor.toLowerCase()) ? `${title} | ${vendor}` : title;
  const metaTitle = truncate(Array.from(withVendor).length <= 60 ? withVendor : title, 60);
  const metaDescription = truncate(
    text || [title, type, vendor, tags.slice(0, 3).join(", ")].filter(Boolean).join(" · "),
    155
  );
  const altText = truncate(type && !title.toLowerCase().includes(type.toLowerCase()) ? `${title} - ${type}` : title, 110);

  return { metaTitle, metaDescription, altText };
}

async function llmSeo(product) {
  const prompt = `Write SEO metadata for this ecommerce product as strict JSON with keys
metaTitle (max 60 chars), metaDescription (max 155 chars), altText (max 110 chars).
Use only facts given below. Never invent shipping, returns, price, material or quality claims.
Write in the language of the product title.
Product title: ${product.title}
Product type: ${product.productType || ""}
Vendor: ${product.vendor || ""}
Tags: ${(product.tags || []).join(", ")}
Description: ${plainText(product.descriptionHtml).slice(0, 1000)}
Respond with JSON only, no markdown fences.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
      max_tokens: 400,
      messages: [{ role: "user", content: prompt }]
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`Anthropic API error ${res.status}`);

  const data = await res.json();
  const text = (data.content?.find(c => c.type === "text")?.text || "").replace(/^\s*```(json)?|```\s*$/g, "");
  const parsed = JSON.parse(text);
  const fallback = templateSeo(product);
  return {
    metaTitle: truncate(parsed.metaTitle || fallback.metaTitle, 60),
    metaDescription: truncate(parsed.metaDescription || fallback.metaDescription, 155),
    altText: truncate(parsed.altText || fallback.altText, 110)
  };
}

async function generateSeo(product) {
  if (HAS_LLM_KEY) {
    try {
      return await llmSeo(product);
    } catch (err) {
      console.error("LLM SEO generation failed, falling back to template:", err.message);
    }
  }
  return templateSeo(product);
}

module.exports = { generateSeo, templateSeo, plainText, HAS_LLM_KEY };
