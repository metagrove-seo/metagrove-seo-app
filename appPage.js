// The screen merchants see inside Shopify admin.
function appPage(apiKey) {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="shopify-api-key" content="${apiKey}">
<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
<title>Metagrove SEO</title>
<style>
body{font:14px/1.5 -apple-system,"Segoe UI",sans-serif;background:#f1f1f1;color:#303030;margin:0;padding:20px}
main{max-width:640px;margin:0 auto}h1{font-size:20px}h2{font-size:15px;margin:0 0 8px}
section{background:#fff;border-radius:12px;padding:16px;margin-bottom:16px;box-shadow:0 1px 2px #0002}
button{font:inherit;padding:7px 14px;border-radius:8px;border:1px solid #ccc;background:#fff;cursor:pointer;margin:4px 6px 0 0}
button.primary{background:#303030;color:#fff;border-color:#303030}button:disabled{opacity:.5;cursor:default}
.warn{background:#fff4d6;border-radius:8px;padding:10px;margin:8px 0}[hidden]{display:none}a{color:#005bd3}
</style></head><body><main>
<h1>Metagrove SEO</h1>
<div id="error" class="warn" hidden></div>
<section><h2>Automatic SEO</h2>
<p>When you add or edit a product, we fill in any <b>empty</b> search title, search description and image alt text, using your product's own details. Text you wrote yourself is never changed.</p>
<div id="blocked" class="warn" hidden></div></section>
<section><h2>Existing products</h2>
<p id="progress">Fill the empty SEO fields on all products you already have.</p>
<button class="primary" id="run" disabled>Fill missing SEO now</button></section>
<section><h2>Your plan</h2><p id="plan">Loading…</p>
<button id="growth" disabled>Growth: $9.99 per 30 days (up to 100 products)</button>
<button id="scale" disabled>Scale: $19.99 per 30 days (over 100 products)</button>
<button id="cancel" hidden>Cancel paid plan</button>
<p>Free for up to 10 products.</p></section>
<p><a href="/support" target="_blank">Help</a> · <a href="/privacy" target="_blank">Privacy</a></p>
</main><script>
const $ = id => document.getElementById(id);
async function api(path, body) {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { authorization: "Bearer " + await shopify.idToken(), "content-type": "application/json" },
    body: body && JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}
function fail(err) { $("error").textContent = err.message; $("error").hidden = false; }
let timer;
async function load() {
  clearTimeout(timer);
  const s = await api("/api/status");
  $("error").hidden = true;
  const current = s.subscription || "Free";
  $("plan").textContent = "Current plan: " + current + ". Products in your store: " + s.count + ".";
  $("blocked").hidden = s.allowed;
  $("blocked").textContent = "Paused: " + s.count + " products need the " + s.needed + " plan.";
  $("growth").disabled = current === "Growth" || s.count > 100;
  $("scale").disabled = current === "Scale";
  $("cancel").hidden = !s.subscription;
  const job = s.job;
  $("run").disabled = !s.allowed || !!(job && job.running);
  if (job) {
    $("progress").textContent = (job.running ? "Working… " : "Done. ") + "Checked " + job.checked +
      ", updated " + job.filled + (job.failed ? ", failed " + job.failed : "") + "." + (job.error ? " " + job.error : "");
    if (job.running) timer = setTimeout(() => load().catch(fail), 2000);
  }
}
const click = (id, fn) => $(id).addEventListener("click", () => fn().catch(fail));
click("run", async () => { $("run").disabled = true; await api("/api/optimize", {}); await load(); });
for (const [id, plan] of [["growth", "Growth"], ["scale", "Scale"]]) {
  click(id, async () => { window.open((await api("/api/subscribe", { plan })).url, "_top"); });
}
click("cancel", async () => {
  const button = $("cancel");
  if (button.dataset.sure !== "yes") { button.dataset.sure = "yes"; button.textContent = "Press again to cancel your plan"; return; }
  delete button.dataset.sure; button.textContent = "Cancel paid plan";
  await api("/api/cancel", {}); await load();
});
load().catch(fail);
</script></body></html>`;
}

module.exports = { appPage };
