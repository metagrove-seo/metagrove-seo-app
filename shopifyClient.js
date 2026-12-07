// Shopify Admin GraphQL: reads a product, fills ONLY its empty SEO fields, so a
// merchant's own text is never overwritten (this also ends the update-webhook loop).

const API = "2026-10";
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function gql(shop, accessToken, query, variables) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://${shop}/admin/api/${API}/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(20000)
    });
    const json = res.ok ? await res.json() : null;
    const throttled = res.status === 429 || json?.errors?.some?.(e => e.extensions?.code === "THROTTLED");
    if ((throttled || res.status >= 500) && attempt < 5) { await sleep(attempt * 1000); continue; }
    if (!res.ok) throw new Error(`Shopify GraphQL failed: ${res.status}`);
    if (json.errors) throw new Error(`Shopify GraphQL: ${JSON.stringify(json.errors)}`);
    return json.data;
  }
}

function check(errors) {
  if (errors && errors.length) throw new Error(errors.map(e => e.message).join("; "));
}

const PRODUCT_FIELDS = `id title productType vendor tags descriptionHtml
  seo { title description }
  media(first: 100) { nodes { id alt mediaContentType } }`;

const images = p => p.media.nodes.filter(m => m.mediaContentType === "IMAGE");
const needsSeo = p => !p.seo.title || !p.seo.description || images(p).some(m => !m.alt);

// Writes what is missing on an already-fetched product. Returns the filled field names.
async function fillProduct(shop, accessToken, product, generate) {
  if (!needsSeo(product)) return [];
  const seo = await generate(product);
  const updated = [];

  const fields = {};
  // Shopify discards a value identical to the product's own title or description (it
  // already shows those by default), so writing it would only report a false "filled".
  if (!product.seo.title && seo.metaTitle && seo.metaTitle !== product.title) fields.title = seo.metaTitle;
  if (!product.seo.description && seo.metaDescription && seo.metaDescription !== product.descriptionHtml) fields.description = seo.metaDescription;
  if (Object.keys(fields).length) {
    // Send both keys so setting one never clears the other.
    const next = { title: product.seo.title, description: product.seo.description, ...fields };
    const d = await gql(shop, accessToken,
      `mutation($product: ProductUpdateInput!) { productUpdate(product: $product) { userErrors { message } } }`,
      { product: { id: product.id, seo: next } });
    check(d.productUpdate.userErrors);
    updated.push(...Object.keys(fields));
  }

  const all = images(product);
  const media = all
    .map((m, i) => ({ id: m.id, empty: !m.alt, alt: all.length > 1 ? `${seo.altText} (${i + 1})` : seo.altText }))
    .filter(m => m.empty)
    .map(({ id, alt }) => ({ id, alt }));
  if (media.length) {
    // Deprecated in favour of fileUpdate, which would need the extra write_files scope.
    const d = await gql(shop, accessToken,
      `mutation($productId: ID!, $media: [UpdateMediaInput!]!) { productUpdateMedia(productId: $productId, media: $media) { mediaUserErrors { message } } }`,
      { productId: product.id, media });
    check(d.productUpdateMedia.mediaUserErrors);
    updated.push("altText");
  }
  return updated;
}

async function optimizeProduct({ shop, accessToken, productId, generate }) {
  const { product } = await gql(shop, accessToken,
    `query($id: ID!) { product(id: $id) { ${PRODUCT_FIELDS} } }`,
    { id: `gid://shopify/Product/${productId}` });
  return product ? fillProduct(shop, accessToken, product, generate) : [];
}

async function productPage(shop, accessToken, cursor) {
  const { products } = await gql(shop, accessToken,
    `query($cursor: String) { products(first: 20, after: $cursor) { nodes { ${PRODUCT_FIELDS} } pageInfo { hasNextPage endCursor } } }`,
    { cursor });
  return products;
}

module.exports = { gql, optimizeProduct, fillProduct, productPage, needsSeo };
