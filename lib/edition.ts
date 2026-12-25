import "server-only";
import { headers } from "next/headers";
import { paymentsOpen, piKeyFor } from "./piAccess";

/** Hostnames that serve the Pi edition (Pi Browser / PiNet). Comma-separated in PI_HOSTS. */
export const PI_HOSTS = (process.env.PI_HOSTS ?? "pi.buildthebunker.com,testnet.buildthebunker.com,play.buildthebunker.com,the-bunker-two.vercel.app,thebunker-pi.vercel.app,bunker-testnet.vercel.app")
  .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

export function isPiHost(host: string | null | undefined): boolean {
  return PI_HOSTS.includes((host ?? "").toLowerCase().split(":")[0]);
}

/** Hosts of the Testnet Pi app (its own API key and domain-verification key). */
export const PI_TESTNET_HOSTS = (process.env.PI_TESTNET_HOSTS ?? "testnet.buildthebunker.com,bunker-testnet.vercel.app")
  .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

/**
 * play.buildthebunker.com is a second address of the Mainnet app: Pi does not list an app whose address
 * starts with "pi", so it replaces pi.buildthebunker.com as the public one; the old address keeps working.
 */
/** Hosts of the App Studio "Converted" listing of the Mainnet game (its own Pi app, API key and wallet). */
export const PI_STUDIO_HOSTS = (process.env.PI_STUDIO_HOSTS ?? "the-bunker-two.vercel.app,thebunker-pi.vercel.app")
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
  return piKeyFor(await piApp(), process.env);
}

/**
 * The Pi API key that owns payments made on this host: exactly one per app, never another app's
 * (see lib/piAccess.ts). Kept as a list for the callers that iterate.
 */
export async function piApiKeys(): Promise<string[]> {
  const key = piKeyFor(await piApp(), process.env);
  return key ? [key] : [];
}

/** Can Pioneers pay on this host right now? See paymentsOpen in lib/piAccess.ts. */
export async function piPaymentsOpen(): Promise<boolean> {
  return paymentsOpen(await piApp(), process.env);
}

/** True when this request is for the Pi edition: Pi sign-in, Pi payments, no Stripe. */
export async function isPiEdition(): Promise<boolean> {
  const h = await headers();
  return isPiHost(h.get("x-forwarded-host") ?? h.get("host"));
}
