# WarungBridge

**Price in rupiah. Get paid on Stellar.**

Indonesia runs on QR codes: 71.91 million QRIS users and 51.31 million merchants
(October 2026), almost all of them micro and small businesses. But QRIS stops at
the border: it settles only between Indonesian accounts, so a buyer in another
country cannot pay a QRIS sticker at all. A warung, craft seller, or family shop that wants to sell to a buyer
abroad — or receive money from a relative working overseas (Indonesia receives
roughly US$17.6B a year in remittances) — falls back to screenshots and
"did it arrive yet?" messages.

WarungBridge is a payment standee for that merchant:

1. The merchant prices in **rupiah**, the way they already think, and sets their
   own IDR rate for XLM or USDC. WarungBridge does not quote FX.
2. It generates a **SEP-0007 payment QR** (`web+stellar:pay`) plus a shareable
   link. The order id travels as the transaction **memo**.
3. It polls **Horizon** and auto-reconciles: when a payment matching the exact
   amount, asset, destination, and order memo lands, the standee flips to
   **Paid** and produces a bilingual (English/Indonesian) receipt ready to paste
   into WhatsApp.
4. The standee is printable for the shop counter, like a QRIS sticker.
5. Cash-out: the merchant holds XLM/USDC in their own wallet and converts to
   rupiah through a SEP-24 anchor (interactive deposit/withdrawal) when they
   need local money. Anchor integration is roadmap; the balance is never
   custodied by WarungBridge.

Pure Classic Stellar: no custody and no smart contract to audit — SEP-0007
payment requests plus Horizon reconciliation only.

Built for **Build Your Bridge** (Stellar Chile · Stellar Türkiye · Rise In),
Payments & Remittances track.

## Demo proof (Stellar testnet)

- Demo merchant account: `GCQAECTTSKPMBDBMDWDHAXVS742QWC3JY5AWWPNSX62ITB4TL2RUBXLF`
- Demo order: Rp150.000 at Rp16.000/XLM = **9.375 XLM**, memo `WB-DEMO-150K`
- Payment transaction:
  [`d5312c13ea45c5b6bc4346c21415223875676c030829a62655ca32065291e15f`](https://stellar.expert/explorer/testnet/tx/d5312c13ea45c5b6bc4346c21415223875676c030829a62655ca32065291e15f)
  (ledger 6279850, successful)
- Open the app with no URL hash and it loads this demo order; the status box
  confirms **Paid** from live Horizon data. Click *New order id* to watch a
  fresh, unpaid order instead.

## Run it

No build step. Any static server works:

```bash
npm run serve          # python3 -m http.server 4173
# open http://localhost:4173
npm test               # node --test, 10 unit tests over core.js
```

To reproduce the demo payment on a fresh testnet account:

```bash
npm install
node scripts/demo-tx.mjs
```

## How it works

| Piece | Stellar tool |
|---|---|
| Payment request QR/link | SEP-0007 `web+stellar:pay` URI (destination, amount, asset, memo) |
| Order tracking | Text memo = order id, matched against Horizon payment records |
| Confirmation | Horizon testnet API (`/accounts/:id/payments`, `/transactions/:hash`) |
| Address safety | Full StrKey validation (base32 + CRC16-XModem checksum) before a QR is issued |
| Demo payment | `@stellar/stellar-sdk` + Friendbot (script only; the app itself is dependency-light) |

Core logic lives in `core.js` as pure functions shared by the UI and the tests:
IDR→asset conversion (7-decimal Stellar amounts), SEP-7 URI building, payment
matching, and shareable order encoding in the URL hash.

## What's live vs. roadmap

**Live now:** IDR-first pricing, SEP-7 QR + shareable link, printable standee,
Horizon auto-reconciliation with memo matching, bilingual WhatsApp receipt,
XLM and USDC (with issuer) support, address checksum validation. Testnet.

**Not yet (honest list):** mainnet switch, a Soroban escrow/split contract for
family remittances, live FX rate suggestion, and SEP-24 anchor cash-out to IDR.
The merchant-set rate is deliberate for the MVP: the merchant, not an oracle,
decides what a rupiah price means today. Each order honours that rate for
**5 minutes** (`expiresAt`); after the window the order is flagged expired
instead of settling at a stale price, so FX movement risk sits with a fresh
quote, not a silent loss. Underpayments, overpayments, duplicate memo
payments (same tx hash seen twice), and expired orders are classified
explicitly (`paymentVerdict`) rather than silently accepted.

## Why this is not another payment link

Generic Stellar payment links already exist and have won hackathons. WarungBridge
is built for one specific merchant: QRIS-native, rupiah-pricing, WhatsApp-first,
selling across a border QRIS cannot cross. The differentiators are IDR-first
pricing, order-memo auto-reconciliation (no screenshot verification), a printable
counter standee, and a bilingual receipt — the exact workflow of an Indonesian
micro-merchant, on Stellar rails.

## License

MIT
