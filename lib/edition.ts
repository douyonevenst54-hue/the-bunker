import "server-only";
import { headers } from "next/headers";

/** Hostnames that serve the Pi edition (Pi Browser / PiNet). Comma-separated in PI_HOSTS. */
export const PI_HOSTS = (process.env.PI_HOSTS ?? "pi.buildthebunker.com,testnet.buildthebunker.com,play.buildthebunker.com,the-bunker-two.vercel.app,thebunker-pi.vercel.app,bunker-testnet.vercel.app")
  .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

export function isPiHost(host: string | null | undefined): boolean {
  return PI_HOSTS.includes((host ?? "").toLowerCase().split(":")[0]);
}

/** Hosts of the Testnet Pi app (its own API key and domain-verification key). */
export const PI_TESTNET_HOSTS = (process.env.PI_TESTNET_HOSTS ?? "testnet.buildthebunker.com,bunker-testnet.vercel.app")
  .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

/** Hosts of the App Studio "Converted" listing of the Mainnet game (its own Pi app, API key and wallet). */
export const PI_STUDIO_HOSTS = (process.env.PI_STUDIO_HOSTS ?? "play.buildthebunker.com,the-bunker-two.vercel.app,thebunker-pi.vercel.app")
  .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

async function host(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-host") ?? h.get("host") ?? "").toLowerCase().split(":")[0];
}

/** Which Pi app this request belongs to. */
export async function piNetwork(): Promise<"testnet" | "mainnet"> {
  return PI_TESTNET_HOSTS.includes(await host()) ? "testnet" : "mainnet";
}

/** Which Pi app (Developer Portal Testnet, Developer Portal Mainnet, or App Studio listing) serves this request. */
export async function piApp(): Promise<"testnet" | "mainnet" | "studio"> {
  const h = await host();
  if (PI_TESTNET_HOSTS.includes(h)) return "testnet";
  return PI_STUDIO_HOSTS.includes(h) ? "studio" : "mainnet";
}

/** Server API key of the Pi app serving this request (each Pi app has its own key). */
export async function piApiKey(): Promise<string | undefined> {
  const app = await piApp();
  if (app === "testnet") return process.env.PI_API_KEY_TESTNET;
  if (app === "studio") return process.env.PI_API_KEY_STUDIO;
  return process.env.PI_API_KEY;
}

/**
 * Every Pi API key that may own a payment made on this host, in the order to try.
 * testnet.buildthebunker.com is both the Developer Portal Testnet app and the App Studio listing
 * (thebunkerkqt4560.pinet.com), so a payment there may belong to either app.
 */
export async function piApiKeys(): Promise<string[]> {
  const app = await piApp();
  const keys = app === "testnet" ? [process.env.PI_API_KEY_TESTNET, process.env.PI_API_KEY_APPSTUDIO]
    : app === "studio" ? [process.env.PI_API_KEY_STUDIO, process.env.PI_API_KEY_APPSTUDIO]
    : [process.env.PI_API_KEY];
  return keys.filter((k): k is string => !!k);
}

/** True when this request is for the Pi edition: Pi sign-in, Pi payments, no Stripe. */
export async function isPiEdition(): Promise<boolean> {
  const h = await headers();
  return isPiHost(h.get("x-forwarded-host") ?? h.get("host"));
}
