import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isValidStellarAddress, idrToAsset, formatIdr, makeOrderId,
  buildSep7Uri, paymentMatchesOrder, encodeOrder, decodeOrder,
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

test("order hash round-trips", () => {
  const o = { shop: "Landoo Tie-Dye", idr: 150000, memo: "WB-TEST1" };
  assert.deepEqual(decodeOrder(encodeOrder(o)), o);
  assert.equal(decodeOrder("!!!not-base64!!!"), null);
});
