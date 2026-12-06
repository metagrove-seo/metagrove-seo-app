// Shopify Admin GraphQL client: writes generated SEO fields onto a product.
// Only fills fields that are empty, so a merchant's own text is never overwritten
// (this also stops our own write from re-triggering endless products/update work).

const API = "2026-10";

async function gql(shop, accessToken, query, variables) {
  const res = await fetch(`https://${shop}/admin/api/${API}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error(`Shopify GraphQL failed: ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(`Shopify GraphQL: ${JSON.stringify(json.errors)}`);
  return json.data;
}

function check(errors) {
  if (errors && errors.length) throw new Error(errors.map(e => e.message).join("; "));
}

async function writeSeoToProduct({ shop, accessToken, productId, seo }) {
  if (!shop || !accessToken) {
    console.log("[shopifyClient] DEMO MODE (no shop/accessToken) — would update product", productId, "with:", seo);
    return { demo: true, seo };
  }

  const id = `gid://shopify/Product/${productId}`;
  const { product } = await gql(shop, accessToken,
    `query($id: ID!) { product(id: $id) { seo { title description } media(first: 50) { nodes { id alt mediaContentType } } } }`,
    { id });
  if (!product) return { demo: false, updated: [] };
  const updated = [];

  const fields = {};
  if (!product.seo.title) fields.title = seo.metaTitle;
  if (!product.seo.description) fields.description = seo.metaDescription;
  if (Object.keys(fields).length) {
    // Send both keys so setting one never clears the other.
    const next = { title: product.seo.title, description: product.seo.description, ...fields };
    const d = await gql(shop, accessToken,
      `mutation($product: ProductUpdateInput!) { productUpdate(product: $product) { userErrors { message } } }`,
      { product: { id, seo: next } });
    check(d.productUpdate.userErrors);
    updated.push(...Object.keys(fields));
  }

  const media = product.media.nodes
    .filter(m => m.mediaContentType === "IMAGE" && !m.alt)
    .map(m => ({ id: m.id, alt: seo.altText }));
  if (media.length) {
    // Deprecated in favour of fileUpdate, which would need the extra write_files scope.
    const d = await gql(shop, accessToken,
      `mutation($productId: ID!, $media: [UpdateMediaInput!]!) { productUpdateMedia(productId: $productId, media: $media) { mediaUserErrors { message } } }`,
      { productId: id, media });
    check(d.productUpdateMedia.mediaUserErrors);
    updated.push("altText");
  }

  return { demo: false, updated };
}

module.exports = { writeSeoToProduct };
