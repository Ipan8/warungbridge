// Creates a testnet demo merchant account (Friendbot-funded) and sends it the
// demo order payment (9.375 XLM, memo WB-DEMO-150K) so the app's
// auto-reconciliation can be verified against real Horizon data.
// The secret key is printed ONCE to stdout for the operator to store outside
// the repo — it is a throwaway testnet key with no real funds. Never commit it.
import * as StellarSdk from "@stellar/stellar-sdk";

const server = new StellarSdk.Horizon.Server("https://horizon-testnet.stellar.org");
const pair = StellarSdk.Keypair.random();
console.log("DEMO_ADDRESS=" + pair.publicKey());
console.log("DEMO_SECRET=" + pair.secret());

const fb = await fetch(`https://friendbot.stellar.org?addr=${pair.publicKey()}`);
if (!fb.ok) throw new Error("Friendbot failed: " + fb.status);
console.log("friendbot funded");

const account = await server.loadAccount(pair.publicKey());
const tx = new StellarSdk.TransactionBuilder(account, {
  fee: StellarSdk.BASE_FEE,
  networkPassphrase: StellarSdk.Networks.TESTNET,
})
  .addOperation(StellarSdk.Operation.payment({
    destination: pair.publicKey(),
    asset: StellarSdk.Asset.native(),
    amount: "9.375",
  }))
  .addMemo(StellarSdk.Memo.text("WB-DEMO-150K"))
  .setTimeout(60)
  .build();
tx.sign(pair);
const res = await server.submitTransaction(tx);
console.log("DEMO_TX=" + res.hash);
console.log("EXPLORER=https://stellar.expert/explorer/testnet/tx/" + res.hash);
