import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isValidStellarAddress, idrToAsset, formatIdr, makeOrderId,
  buildSep7Uri, paymentMatchesOrder, paymentVerdict, encodeOrder, decodeOrder,
} from "../core.js";

// Well-known valid testnet-style account id (Stellar docs example).
const VALID = "GDGUF4SCNINRDCRUIVOMDYGIMXOWVP3ZLMTL2OGQIWMFDDSECZSFQMQV";

test("address validation accepts valid, rejects typos", () => {
  assert.equal(isValidStellarAddress(VALID), true);
  assert.equal(isValidStellarAddress(VALID.slice(0, -1) + "A"), false);
  assert.equal(isValidStellarAddress("GABC"), false);
  assert.equal(isValidStellarAddress(""), false);
  assert.equal(isValidStellarAddress(null), false);
});

test("IDR conversion rounds to 7 decimals", () => {
  assert.equal(idrToAsset(150000, 16000), 9.375);
  assert.equal(idrToAsset(10000, 3), 3333.3333333);
  assert.equal(idrToAsset(0, 16000), null);
  assert.equal(idrToAsset(150000, 0), null);
});

test("IDR formatting uses dot thousands", () => {
  assert.equal(formatIdr(150000), "Rp150.000");
  assert.equal(formatIdr(1000000), "Rp1.000.000");
});

test("order id fits a text memo", () => {
  const id = makeOrderId();
  assert.match(id, /^WB-[A-Z0-9]+$/);
  assert.ok(new TextEncoder().encode(id).length <= 28);
});

test("SEP-7 URI for XLM and USDC", () => {
  const xlm = buildSep7Uri({ destination: VALID, amount: 9.375, memo: "WB-TEST1" });
  assert.ok(xlm.startsWith("web+stellar:pay?"));
  assert.ok(xlm.includes(`destination=${VALID}`));
  assert.ok(xlm.includes("amount=9.375"));
  assert.ok(xlm.includes("memo=WB-TEST1"));
  assert.ok(xlm.includes("memo_type=MEMO_TEXT"));
  assert.ok(!xlm.includes("asset_code"));
  const usdc = buildSep7Uri({ destination: VALID, amount: 9.375, asset: { code: "USDC", issuer: VALID }, memo: "WB-TEST1" });
  assert.ok(usdc.includes("asset_code=USDC"));
  assert.ok(usdc.includes(`asset_issuer=${VALID}`));
});

test("payment matching requires amount, asset, destination and memo", () => {
  const order = { destination: VALID, amount: 9.375, assetCode: "XLM", memo: "WB-TEST1" };
  const rec = { type: "payment", to: VALID, amount: "9.3750000", asset_type: "native" };
  assert.equal(paymentMatchesOrder(rec, "WB-TEST1", order), true);
  assert.equal(paymentMatchesOrder(rec, "WB-OTHER", order), false);
  assert.equal(paymentMatchesOrder({ ...rec, amount: "9.3740000" }, "WB-TEST1", order), false);
  assert.equal(paymentMatchesOrder({ ...rec, asset_type: "credit_alphanum4", asset_code: "USDC" }, "WB-TEST1", order), false);
  assert.equal(paymentMatchesOrder({ ...rec, type: "create_account" }, "WB-TEST1", order), false);
});

test("verdict: underpaid and overpaid are flagged, not settled", () => {
  const order = { destination: VALID, amount: 9.375, assetCode: "XLM", memo: "WB-TEST1" };
  const rec = { type: "payment", to: VALID, amount: "9.3750000", asset_type: "native", transaction_hash: "aaa" };
  assert.equal(paymentVerdict(rec, "WB-TEST1", order), "paid");
  assert.equal(paymentVerdict({ ...rec, amount: "9.0000000" }, "WB-TEST1", order), "underpaid");
  assert.equal(paymentVerdict({ ...rec, amount: "10.0000000" }, "WB-TEST1", order), "overpaid");
  assert.equal(paymentVerdict(rec, "WB-OTHER", order), "mismatch");
});

test("verdict: duplicate memo payment is flagged by tx hash", () => {
  const order = { destination: VALID, amount: 9.375, assetCode: "XLM", memo: "WB-TEST1" };
  const rec = { type: "payment", to: VALID, amount: "9.3750000", asset_type: "native", transaction_hash: "aaa" };
  const seen = new Set(["aaa"]);
  assert.equal(paymentVerdict(rec, "WB-TEST1", order, { seenTxHashes: seen }), "duplicate");
  assert.equal(paymentVerdict({ ...rec, transaction_hash: "bbb" }, "WB-TEST1", order, { seenTxHashes: seen }), "paid");
});

test("verdict: expired order (rate window passed) does not settle", () => {
  const order = { destination: VALID, amount: 9.375, assetCode: "XLM", memo: "WB-TEST1", expiresAt: 1000 };
  const rec = { type: "payment", to: VALID, amount: "9.3750000", asset_type: "native", transaction_hash: "aaa" };
  assert.equal(paymentVerdict(rec, "WB-TEST1", order, { now: 999 }), "paid");
  assert.equal(paymentVerdict(rec, "WB-TEST1", order, { now: 1001 }), "expired");
});

test("order hash round-trips", () => {
  const o = { shop: "Landoo Tie-Dye", idr: 150000, memo: "WB-TEST1" };
  assert.deepEqual(decodeOrder(encodeOrder(o)), o);
  assert.equal(decodeOrder("!!!not-base64!!!"), null);
});
