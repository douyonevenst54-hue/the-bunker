import { isPiEdition, piApp } from "@/lib/edition";

/**
 * Pi Developer Portal domain verification: https://<app domain>/validation-key.txt
 * Each Pi app (Testnet / Mainnet) has its own key, set in Vercel as
 * PI_VALIDATION_KEY_TESTNET, PI_VALIDATION_KEY and PI_VALIDATION_KEY_STUDIO (App Studio listing).
 */
export async function GET() {
  const app = (await isPiEdition()) ? await piApp() : null;
  const key = app === "testnet" ? process.env.PI_VALIDATION_KEY_TESTNET
    : app === "studio" ? process.env.PI_VALIDATION_KEY_STUDIO
    : app === "mainnet" ? process.env.PI_VALIDATION_KEY
    : undefined;
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key.trim(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
