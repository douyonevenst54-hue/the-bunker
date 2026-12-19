# Christmas 2026 Testnet gift
- Window: December 19–26 Eastern, closed from December 27 00:00 EST.
- 0.1 Test-Pi once per eligible Pi account, maximum ten distinct activated recipient wallets and 1 Test-Pi total. This replaces rather than duplicates the normal Room 1 reward for gift recipients. No Room 1 completion required.
- Eligible wallet reservations are serializable. Inactive/duplicate wallets do not consume a slot. If there is an uncertain send, the reserved slot remains held for manual reconciliation; never simply reset a possibly sent claim.
- The flag defaults off. No Mainnet operation is supported by the Christmas path. Enable only after reviewing the paired Testnet app, database migration, app wallet, API key, and funding. Do not use fake chain outside the isolated tests.
- Before any public launch, conduct an authorized real Testnet smoke test with a genuine participant: verify the transaction and distinct recipient using the existing read-only audit script. Confirm that the production portal recognizes the paired staging app's completed A2U payments. Testnet funds have no monetary value.
- Local acceptance uses a fresh database named christmas_test, mock Pi API and fake chain. See tests/christmas-giveaway.mjs and the Christmas Testnet gift acceptance workflow. It runs during the actual campaign window. The isolated run is not proof of real Pi payouts.
