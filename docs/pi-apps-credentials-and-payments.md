# Pi apps: credentials, payments switch and the stable baseline

Written December 25, 2026. Names only: no secret value belongs in this file, in chat, in logs or in a commit.

## Stable baseline

- Branch `stable/2026-12-24` = commit `102c3e7` (never push to it). This is what the main site, the Mainnet app and Testnet run.
- Roll back the main site and Mainnet app: in Vercel, promote deployment `dpl_6uyHJG3G2h8AxwkrRPrdTmiqhamj`.
- Roll back Testnet: point `testnet.buildthebunker.com` and `bunker-testnet.vercel.app` at deployment `dpl_3Ntf6xZi6YVpfFtucV3UszywSANk`.
- A push to `main` publishes to the live site. Development happens on `dev/hackathon-next`, which Vercel does not build
  (see `vercel.json`); its checks run in GitHub Actions against a throwaway database.

## One Pi app, one set of secrets

| Pi app | Addresses | Network | Server key | Reward wallet secret | Payments switch |
|---|---|---|---|---|---|
| Developer Portal Testnet | testnet.buildthebunker.com, bunker-testnet.vercel.app | Pi Testnet | `PI_API_KEY_TESTNET` | `PI_WALLET_SEED_TESTNET` | open unless `PI_PAYMENTS_TESTNET=closed` |
| Developer Portal Mainnet | play.buildthebunker.com (public), pi.buildthebunker.com (old, still works) | Pi Mainnet | `PI_API_KEY` | `PI_WALLET_SEED` | closed unless `PI_PAYMENTS_MAINNET=open` |
| App Studio listing | thebunker-pi.vercel.app | (listing) | `PI_API_KEY_STUDIO` | none: never pays out | closed unless `PI_PAYMENTS_STUDIO=open` |

The mapping lives in `lib/piAccess.ts` and nowhere else. `tests/pi-purchase.cjs` fails the build if any other file
reads a Pi key by name, if browser code reads a server setting, or if one app can resolve another app's key or wallet.
`PI_API_KEY_APPSTUDIO` is no longer read by the code and can be deleted from Vercel.

## When Pi approves the Mainnet wallets

1. Connect both wallets on the Mainnet app's Settings page (App wallets).
2. In Vercel, Production only: set `PI_PAYMENTS_MAINNET` to `open`. Add `PI_WALLET_SEED` only if Mainnet rewards are wanted.
3. Redeploy production, then point the two Testnet addresses back at the Testnet build.
4. Buy one Bunker Pass with a real account and confirm the transaction on the Mainnet block explorer.

Until step 2, the Bunker Pass page shows "Pi payments open soon" in English or Kreyòl instead of the pay buttons, and the
server refuses new purchases with `payments_closed`. Finishing or recovering a payment that already exists still works.

## Purchase checks (app/api/pi/payments, lib/piPurchase.ts)

- The payment is read from Pi with this app's key; browser-supplied amounts and ids are never trusted.
- It must belong to the signed-in Pioneer, be user-to-app, be on this app's network, and match the exact price of its kind.
- A grant needs Pi's approval, completion and a verified transaction whose id matches.
- One payment grants once (unique payment id, serializable transaction). One transaction id pays for one payment (unique index).
- A Pioneer who already has the supporter badge is not charged for it again.
- The pay button ignores a second tap while a payment is in flight.
