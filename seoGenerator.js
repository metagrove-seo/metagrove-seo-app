// Turns a Shopify product payload into SEO fields (meta title, meta description, image alt text).
// Uses an LLM when ANTHROPIC_API_KEY is set; otherwise falls back to a deterministic
// template so the pipeline is demoable and testable with zero cost/credentials.

const HAS_LLM_KEY = Boolean(process.env.ANTHROPIC_API_KEY);

function truncate(str, max) {
  return str.length <= max ? str : str.slice(0, max - 1).trimEnd() + "…";
}

function templateSeo(product) {
  const title = product.title || "Product";
  const type = product.product_type || "";
  const vendor = product.vendor || "";
  const tags = Array.isArray(product.tags) ? product.tags : (product.tags || "").split(",").map(t => t.trim()).filter(Boolean);

  const metaTitle = truncate(`${title}${vendor ? ` | ${vendor}` : ""}`, 60);
  const descBits = [title, type, tags.slice(0, 3).join(", ")].filter(Boolean);
  const metaDescription = truncate(
    `Shop ${descBits.join(" – ")}. Fast shipping, easy returns.`,
    155
  );
  const altText = truncate(`${title}${type ? ` - ${type}` : ""}`, 125);

  return { metaTitle, metaDescription, altText };
}

async function llmSeo(product) {
  const prompt = `Write SEO metadata for this ecommerce product as strict JSON with keys
metaTitle (max 60 chars), metaDescription (max 155 chars), altText (max 125 chars).
Product title: ${product.title}
Product type: ${product.product_type || ""}
Vendor: ${product.vendor || ""}
Tags: ${product.tags || ""}
Description (may be HTML, ignore tags): ${(product.body_html || "").slice(0, 1000)}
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
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!res.ok) {
    throw new Error(`Anthropic API error ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text?.trim() || "{}";
  const parsed = JSON.parse(text);
  return {
    metaTitle: truncate(parsed.metaTitle || product.title, 60),
    metaDescription: truncate(parsed.metaDescription || "", 155),
    altText: truncate(parsed.altText || product.title, 125)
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

module.exports = { generateSeo, templateSeo, HAS_LLM_KEY };
