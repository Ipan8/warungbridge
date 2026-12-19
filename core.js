// WarungBridge core logic — pure functions, shared by the web app and tests.

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(str) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of str) {
    const idx = B32.indexOf(ch);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

// CRC16-XModem, as used by Stellar StrKey encoding.
function crc16(bytes) {
  let crc = 0x0000;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

/** True if `addr` is a syntactically valid Stellar account id (G…, 56 chars, checksum ok). */
export function isValidStellarAddress(addr) {
  if (typeof addr !== "string" || !/^G[A-Z2-7]{55}$/.test(addr)) return false;
  const raw = base32Decode(addr);
  if (!raw || raw.length !== 35) return false;
  const payload = raw.slice(0, 33);
  const expected = crc16(payload);
  const actual = raw[33] | (raw[34] << 8); // little-endian checksum
  return expected === actual && payload[0] === 0x30; // version byte for account id
}

/** Convert an IDR price to an asset amount at a merchant-set rate (IDR per 1 unit). */
export function idrToAsset(idr, rateIdrPerUnit) {
  if (!(idr > 0) || !(rateIdrPerUnit > 0)) return null;
  const amount = idr / rateIdrPerUnit;
  // Stellar amounts carry at most 7 decimal places.
  return Math.round(amount * 1e7) / 1e7;
}

export function formatIdr(n) {
  return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Short order id that fits a Stellar text memo (≤28 bytes). */
export function makeOrderId(seed = Date.now()) {
  const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, "0");
  return `WB-${seed.toString(36).toUpperCase().slice(-6)}${rand}`;
}

/**
 * Build a SEP-0007 `pay` URI.
 * asset: "XLM" or { code, issuer }.
 */
export function buildSep7Uri({ destination, amount, asset = "XLM", memo, msg }) {
  const params = new URLSearchParams();
  params.set("destination", destination);
  if (amount != null) params.set("amount", String(amount));
  if (asset !== "XLM") {
    params.set("asset_code", asset.code);
    params.set("asset_issuer", asset.issuer);
  }
  if (memo) {
    params.set("memo", memo);
    params.set("memo_type", "MEMO_TEXT");
  }
  if (msg) params.set("msg", msg.slice(0, 300));
  return `web+stellar:pay?${params.toString()}`;
}

/**
 * Decide whether a Horizon payment record settles an order.
 * `record` is a Horizon payment operation; `txMemo` is the memo of its transaction.
 * order: { destination, amount, assetCode, memo }
 */
export function paymentMatchesOrder(record, txMemo, order) {
  if (!record || record.type !== "payment") return false;
  if (record.to !== order.destination) return false;
  if (Math.abs(parseFloat(record.amount) - order.amount) > 1e-7) return false;
  const recordAsset = record.asset_type === "native" ? "XLM" : record.asset_code;
  if (recordAsset !== order.assetCode) return false;
  if (order.memo && txMemo !== order.memo) return false;
  return true;
}

/**
 * Classify a Horizon payment against an order, including edge cases.
 * order may carry `expiresAt` (ms epoch; the merchant rate is honoured for
 * 5 minutes). `seenTxHashes` holds transaction hashes already reconciled,
 * so the same memo paid twice is flagged instead of double-counted.
 * Returns: "paid" | "underpaid" | "overpaid" | "duplicate" | "expired" | "mismatch".
 */
export function paymentVerdict(record, txMemo, order, { now = Date.now(), seenTxHashes = new Set() } = {}) {
  if (!record || record.type !== "payment") return "mismatch";
  if (record.to !== order.destination) return "mismatch";
  const recordAsset = record.asset_type === "native" ? "XLM" : record.asset_code;
  if (recordAsset !== order.assetCode) return "mismatch";
  if (order.memo && txMemo !== order.memo) return "mismatch";
  if (record.transaction_hash && seenTxHashes.has(record.transaction_hash)) return "duplicate";
  if (order.expiresAt && now > order.expiresAt) return "expired";
  const diff = parseFloat(record.amount) - order.amount;
  if (Math.abs(diff) <= 1e-7) return "paid";
  return diff < 0 ? "underpaid" : "overpaid";
}

/** Encode/decode a shareable order into a URL hash fragment. */
export function encodeOrder(order) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(order))))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeOrder(hash) {
  try {
    const b64 = hash.replaceAll("-", "+").replaceAll("_", "/");
    return JSON.parse(decodeURIComponent(escape(atob(b64))));
  } catch {
    return null;
  }
}
