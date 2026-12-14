import type { NextConfig } from "next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.stripe.com\")" },
];

// The Pi edition is shown inside the Pi Browser sandbox and PiNet, so it may be framed by Pi's sites only.
const piHosts = (process.env.PI_HOSTS ?? "pi.buildthebunker.com,testnet.buildthebunker.com,play.buildthebunker.com,the-bunker-two.vercel.app,thebunker-pi.vercel.app,bunker-testnet.vercel.app").split(",").map((h) => h.trim()).filter(Boolean);
const piHostRe = `(${piHosts.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`;
const PI_FRAMERS = "frame-ancestors 'self' https://*.minepi.com https://*.pinet.com https://*.pi.app https://sandbox.minepi.com https://*.piappengine.com";

const config: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: security },
      { source: "/:path*", missing: [{ type: "host", value: piHostRe }], headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] },
      { source: "/:path*", has: [{ type: "host", value: piHostRe }], headers: [{ key: "Content-Security-Policy", value: PI_FRAMERS }] },
    ];
  },
  async rewrites() {
    // Each App Studio listing has its own validation token at the same path; the files are static.
    // beforeFiles: checked before public/ files, so the host-specific file wins.
    return {
      beforeFiles: [
        { source: "/pi-app-validation.txt", has: [{ type: "host", value: "the-bunker-two\\.vercel\\.app" }], destination: "/pi-app-validation-vercel.txt" },
      ],
    };
  },
  async redirects() {
    // Old static URLs from the first prototype.
    return [
      // The Developer Portal Testnet app (thebunker7670.pinet.com) can't change its verified public URL,
      // which App Studio also uses. Hand its visitors to the app's own address so Pi signs them in
      // as that app (rewards need its user ids). Only the page load from PiNet carries this referer.
      { source: "/:path*", has: [{ type: "host", value: "testnet\\.buildthebunker\\.com" }, { type: "header", key: "referer", value: "https://thebunker7670\\.pinet\\.com.*" }],
        destination: "https://bunker-testnet.vercel.app/:path*", permanent: false },
      { source: "/medical", destination: "/room/medical", permanent: true },
      { source: "/medical/", destination: "/room/medical", permanent: true },
    ];
  },
};

export default config;
