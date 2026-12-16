import {
  isValidStellarAddress, idrToAsset, formatIdr, makeOrderId,
  buildSep7Uri, paymentMatchesOrder, encodeOrder, decodeOrder,
} from "./core.js";

// Public testnet demo merchant (see README "Demo proof"). Replace with your own address to receive.
const DEMO_ADDRESS = "GCQAECTTSKPMBDBMDWDHAXVS742QWC3JY5AWWPNSX62ITB4TL2RUBXLF";
const HORIZON = "https://horizon-testnet.stellar.org";

const $ = (id) => document.getElementById(id);
let order = null;
let pollTimer = null;

function currentFormOrder() {
  const assetCode = $("asset").value;
  const idr = parseFloat($("idr").value);
  const rate = parseFloat($("rate").value);
  return {
    shop: $("shop").value.trim() || "Warung",
    item: $("item").value.trim() || "Item",
    idr, rate, assetCode,
    issuer: assetCode === "USDC" ? $("issuer").value.trim() : null,
    destination: $("destination").value.trim(),
    amount: idrToAsset(idr, rate),
    memo: order?.memo || makeOrderId(),
  };
}

function validate(o) {
  if (!isValidStellarAddress(o.destination)) return "That Stellar address is not valid — check for typos (it should start with G and be 56 characters).";
  if (!(o.idr > 0)) return "Enter a price in IDR above zero.";
  if (!(o.rate > 0)) return "Enter the IDR rate you want to use for 1 " + o.assetCode + ".";
  if (o.assetCode === "USDC" && !isValidStellarAddress(o.issuer || "")) return "USDC needs a valid issuer address — or switch back to XLM.";
  if (!o.amount || o.amount <= 0) return "That price converts to zero — lower the rate or raise the price.";
  return null;
}

function render(o) {
  order = o;
  const asset = o.assetCode === "XLM" ? "XLM" : { code: "USDC", issuer: o.issuer };
  const uri = buildSep7Uri({
    destination: o.destination, amount: o.amount, asset, memo: o.memo,
    msg: `${o.shop}: ${o.item} (${formatIdr(o.idr)})`,
  });
  o.uri = uri;
  $("sShop").textContent = o.shop;
  $("sItem").textContent = o.item;
  $("sAssetAmount").textContent = `${o.amount} ${o.assetCode}`;
  $("sIdr").textContent = formatIdr(o.idr);
  $("sOrder").textContent = o.memo;
  $("uriText").textContent = uri;
  if (window.QRCode) {
    QRCode.toCanvas($("qr"), uri, { width: 280, margin: 2, color: { dark: "#14201c", light: "#ffffff" } });
  }
  history.replaceState(null, "", `#${encodeOrder({ ...o, uri: undefined })}`);
  setStatus("waiting", "Waiting for payment…");
  $("receipt").hidden = true;
  startPolling();
}

function setStatus(kind, text) {
  $("statusBox").className = `status ${kind}`;
  $("statusText").textContent = text;
}

async function checkPayment() {
  if (!order) return;
  try {
    const res = await fetch(`${HORIZON}/accounts/${order.destination}/payments?order=desc&limit=20`);
    if (res.status === 404) { setStatus("waiting", "Waiting — destination account not on testnet yet."); return; }
    if (!res.ok) throw new Error(`Horizon ${res.status}`);
    const { _embedded } = await res.json();
    for (const rec of _embedded.records) {
      if (rec.type !== "payment" || rec.to !== order.destination) continue;
      if (Math.abs(parseFloat(rec.amount) - order.amount) > 1e-7) continue; // cheap prefilter before tx fetch
      const txRes = await fetch(`${HORIZON}/transactions/${rec.transaction_hash}`);
      if (!txRes.ok) continue;
      const tx = await txRes.json();
      if (paymentMatchesOrder(rec, tx.memo, order)) {
        showPaid(rec);
        return;
      }
    }
    setStatus("waiting", "Waiting for payment… (checked just now)");
  } catch (e) {
    setStatus("waiting", `Could not reach Horizon (${e.message}) — retrying automatically.`);
  }
}

function showPaid(rec) {
  stopPolling();
  setStatus("paid", "Paid — confirmed on Stellar testnet");
  const explorer = `https://stellar.expert/explorer/testnet/tx/${rec.transaction_hash}`;
  const receiptText =
`✅ Payment received / Pembayaran diterima
${order.shop} — ${order.item}
${formatIdr(order.idr)} = ${order.amount} ${order.assetCode}
Order: ${order.memo}
Tx: ${rec.transaction_hash}`;
  const box = $("receipt");
  box.hidden = false;
  box.textContent = receiptText + "\n";
  const a = document.createElement("a");
  a.href = explorer; a.target = "_blank"; a.rel = "noopener";
  a.textContent = "View transaction on Stellar Expert";
  box.appendChild(a);
  const wa = document.createElement("button");
  wa.type = "button"; wa.textContent = "Copy WhatsApp receipt";
  wa.style.marginTop = "10px";
  wa.onclick = () => navigator.clipboard.writeText(receiptText);
  box.appendChild(document.createElement("br"));
  box.appendChild(wa);
}

function startPolling() {
  stopPolling();
  checkPayment();
  pollTimer = setInterval(checkPayment, 8000);
}
function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

function submitOrder(ev) {
  ev?.preventDefault();
  const o = currentFormOrder();
  const err = validate(o);
  $("formError").hidden = !err;
  if (err) { $("formError").textContent = err; return; }
  render(o);
}

$("orderForm").addEventListener("submit", submitOrder);
$("newOrderBtn").addEventListener("click", () => { if (order) order.memo = makeOrderId(); submitOrder(); });
$("asset").addEventListener("change", () => {
  const isUsdc = $("asset").value === "USDC";
  $("issuerWrap").hidden = !isUsdc;
  $("rateAsset").textContent = $("asset").value;
  if (isUsdc && parseFloat($("rate").value) < 1000) $("rate").value = 16000;
});
$("checkBtn").addEventListener("click", checkPayment);
$("printBtn").addEventListener("click", () => window.print());
$("copyUriBtn").addEventListener("click", (e) => copy(order?.uri, e.target));
$("copyLinkBtn").addEventListener("click", (e) => copy(location.href, e.target));
function copy(text, btn) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const old = btn.textContent; btn.textContent = "Copied ✓";
    setTimeout(() => (btn.textContent = old), 1600);
  });
}

// Boot: restore a shared order from the URL hash, else show the demo order.
const shared = location.hash.length > 1 ? decodeOrder(location.hash.slice(1)) : null;
if (shared && isValidStellarAddress(shared.destination || "")) {
  $("shop").value = shared.shop || ""; $("item").value = shared.item || "";
  $("idr").value = shared.idr; $("rate").value = shared.rate;
  $("asset").value = shared.assetCode || "XLM";
  $("issuerWrap").hidden = shared.assetCode !== "USDC";
  if (shared.issuer) $("issuer").value = shared.issuer;
  $("destination").value = shared.destination;
  order = shared;
  submitOrder();
} else {
  $("destination").value = DEMO_ADDRESS;
  order = { memo: "WB-DEMO-150K" };
  submitOrder();
}
