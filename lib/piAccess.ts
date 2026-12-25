/**
 * Which secrets and switches belong to which Pi app. Pure (no request, no I/O) so tests can check it.
 *
 * THE BUNKER runs three separate Pi apps. Each has its own server key, and Pi only lets a key see
 * its own app's users and payments. An app never falls back to another app's key or wallet:
 *
 *   app      network   server key            reward wallet secret      payments switch
 *   testnet  Testnet   PI_API_KEY_TESTNET    PI_WALLET_SEED_TESTNET    on unless PI_PAYMENTS_TESTNET=closed
 *   mainnet  Mainnet   PI_API_KEY            PI_WALLET_SEED            off unless PI_PAYMENTS_MAINNET=open
 *   studio   (listing) PI_API_KEY_STUDIO     none: never pays out      off unless PI_PAYMENTS_STUDIO=open
 */
export type PiApp = "testnet" | "mainnet" | "studio";
type Env = Record<string, string | undefined>;

export const PI_KEY_VAR: Record<PiApp, string> = { testnet: "PI_API_KEY_TESTNET", mainnet: "PI_API_KEY", studio: "PI_API_KEY_STUDIO" };
/** The App Studio listing has no reward wallet: it only takes sign-ins (and, later, its own payments). */
export const PI_SEED_VAR: Record<PiApp, string | null> = { testnet: "PI_WALLET_SEED_TESTNET", mainnet: "PI_WALLET_SEED", studio: null };
const PAY_SWITCH: Record<PiApp, string> = { testnet: "PI_PAYMENTS_TESTNET", mainnet: "PI_PAYMENTS_MAINNET", studio: "PI_PAYMENTS_STUDIO" };

/** The one server key this app may use, or undefined when it has none. */
export function piKeyFor(app: PiApp, env: Env): string | undefined {
  return env[PI_KEY_VAR[app]]?.trim() || undefined;
}

/**
 * Can Pioneers pay in this app right now? Real-Pi apps stay closed until the owner opens them
 * (after Pi approves and connects the app wallet); without a wallet Pi shows its own error dialog.
 */
export function paymentsOpen(app: PiApp, env: Env): boolean {
  if (!piKeyFor(app, env)) return false;
  const flag = (env[PAY_SWITCH[app]] ?? "").trim().toLowerCase();
  return app === "testnet" ? flag !== "closed" : flag === "open";
}

/** May this app send Pi to players? Only the two Developer Portal apps, each from its own wallet. */
export function payoutSeedVar(app: PiApp, network: "testnet" | "mainnet"): string | null {
  if (app === "studio" || app !== network) return null;
  return PI_SEED_VAR[app];
}

/** The on-chain test double may never run on the live site. */
export function fakeChain(env: Env): boolean {
  return env.PI_A2U_FAKE_CHAIN === "1" && env.VERCEL_ENV !== "production";
}
