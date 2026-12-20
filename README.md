# WarungBridge

**Price in rupiah. Get paid on Stellar.**

Live demo: https://warungbridge-ipan12.vercel.app
Builder profile: https://demo.stellarpassport.xyz/builder/Ipan8
Demo video: https://drive.google.com/file/d/1LNFG73q2O0eXqsmILtSK3D1JwvcP4yLU/view?usp=drivesdk

## The problem

Indonesia runs on QR codes — 51.31 million merchants accepted QRIS as of
October 2026, according to Bank Indonesia's November 2026 Board of Governors
release ([source](https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2825426.aspx)),
and almost all of them are micro and small businesses. But QRIS stops at the
border: it settles only between Indonesian accounts, so a buyer in another
country cannot pay a QRIS sticker at all. A warung, craft seller, or family
shop that wants to sell to a buyer abroad — or receive money from a relative
working overseas — falls back to payment screenshots in chat and "did it
arrive yet?" messages, with no way to match a transfer to a specific order.
WarungBridge replaces the screenshot with proof on Stellar.

## How it works

1. The merchant prices in **rupiah**, the way they already think, and sets
   their own IDR rate for XLM or USDC. WarungBridge does not quote FX.
2. It generates a **SEP-0007 payment QR** (`web+stellar:pay`) plus a shareable
   link. The order id travels as the transaction **memo**. The standee is
   printable for the shop counter, like a QRIS sticker.
3. It polls **Horizon** and auto-reconciles: when a payment matching the exact
   amount, asset, destination, and order memo lands, the standee flips to
   **Paid** on its own — no manual refresh — and produces a bilingual
   (English/Indonesian) receipt ready to paste into WhatsApp, with a
   transaction hash anyone can verify on Stellar Expert.
4. Cash-out is roadmap: the merchant holds XLM/USDC in their own wallet and
   would convert to rupiah through a SEP-24 anchor when they need local
   money. The balance is never custodied by WarungBridge.

Pure Classic Stellar: no custody and no smart contract to audit — SEP-0007
payment requests plus Horizon reconciliation only.

Built for **Build Your Bridge** (Stellar Chile · Stellar Türkiye · Rise In),
Payments & Remittances track.

## Stellar tools used

| Piece | Stellar tool | Status |
|---|---|---|
| Payment request QR/link | SEP-0007 `web+stellar:pay` URI (destination, amount, asset, memo) | Implemented |
| Order tracking | Text memo = order id, matched against Horizon payment records | Implemented |
| Confirmation | Horizon testnet API (`/accounts/:id/payments`, `/transactions/:hash`) polled by the standee | Implemented |
| Public verification | Stellar Expert testnet explorer link on every receipt | Implemented |
| Address safety | Full StrKey validation (base32 + CRC16-XModem checksum) before a QR is issued | Implemented |
| Cash-out to rupiah | SEP-24 anchor interactive deposit/withdrawal | **Roadmap — not implemented** |
| Demo payments | `@stellar/stellar-sdk` + Friendbot (scripts only; the app itself is dependency-light) | Implemented (testnet) |

Core logic lives in `core.js` as pure functions shared by the UI and the
tests: IDR→asset conversion (7-decimal Stellar amounts), SEP-7 URI building,
payment matching, verdict classification (underpaid / overpaid / duplicate /
expired), and shareable order encoding in the URL hash.

## Quickstart

No build step and no environment variables — the app is static files plus
public Horizon testnet reads.

```bash
git clone https://github.com/Ipan8/warungbridge.git
cd warungbridge
npm install        # only needed for the demo-payment script / SDK
npm run serve      # python3 -m http.server 4173
# open http://localhost:4173
```

Or just open the live demo: https://warungbridge-ipan12.vercel.app

To reproduce a demo payment against a fresh Friendbot-funded testnet account:

```bash
npm install
node scripts/demo-tx.mjs
```

## Tests and on-chain proof

```bash
npm test           # node --test — 10/10 passing (verified 19 Dec 2026)
```

The 10 unit tests cover address validation, IDR conversion and formatting,
memo-safe order ids, SEP-7 URIs for XLM and USDC, exact payment matching,
under/over/duplicate/expired verdicts, and order-hash round-tripping.

Real testnet payments for the demo order (Rp150.000 at Rp16.000/XLM =
**9.375 XLM**, memo `WB-DEMO-150K`), both successful and verifiable:

- Recorded live in the demo video (19 Dec 2026), fresh merchant account
  `GDY2N7IZEW23XSE225T6IZGDY7TMIF3O7LTIZPDESRU6W3OJWNLFVL3W`:
  [`ef3289328011345155f41098e2f5aaa0c7d4c0832d98e54ba4df95f6c54b2d53`](https://stellar.expert/explorer/testnet/tx/ef3289328011345155f41098e2f5aaa0c7d4c0832d98e54ba4df95f6c54b2d53)
  (ledger 6334408)
- Original demo merchant account
  `GCQAECTTSKPMBDBMDWDHAXVS742QWC3JY5AWWPNSX62ITB4TL2RUBXLF` — open the app
  with no URL hash and it loads this order, confirming **Paid** from live
  Horizon data:
  [`d5312c13ea45c5b6bc4346c21415223875676c030829a62655ca32065291e15f`](https://stellar.expert/explorer/testnet/tx/d5312c13ea45c5b6bc4346c21415223875676c030829a62655ca32065291e15f)
  (ledger 6279850)

## Honest limits

- **Testnet only.** There is no mainnet switch yet; every payment above is
  Stellar testnet.
- **No cash-out yet.** SEP-24 anchor integration is roadmap, not implemented.
  Until then the merchant holds the balance in their own wallet.
- **Merchant-set rate, honoured 5 minutes per order.** WarungBridge does not
  quote FX; the merchant decides what a rupiah price means today. The
  5-minute rate window and expired-order flagging are implemented and tested
  in `core.js` (`paymentVerdict`); wiring the expiry flag into the live
  standee UI is still pending, so today the window is a stated policy rather
  than a UI-enforced cutoff.
- **No smart contract** — deliberately. A warung does not need one; Classic
  Stellar payments plus memo reconciliation are simpler to run and easier to
  audit. A Soroban escrow/split contract for family remittances is a possible
  later step, not part of this MVP.
- Underpayments, overpayments, and duplicate memo payments are classified
  explicitly in `core.js` rather than silently accepted; surfacing those
  verdicts in the standee UI is pending alongside the expiry flag.

## Why this is not another payment link

Generic Stellar payment links already exist and have won hackathons.
WarungBridge is built for one specific merchant: QRIS-native,
rupiah-pricing, WhatsApp-first, selling across a border QRIS cannot cross.
The differentiators are IDR-first pricing, order-memo auto-reconciliation
(no screenshot verification), a printable counter standee, and a bilingual
receipt — the exact workflow of an Indonesian micro-merchant, on Stellar
rails.

## License

MIT
