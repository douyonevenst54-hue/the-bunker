// Stand-in for Pi's platform API (api.minepi.com) during tests.
import http from "node:http";
const payments = new Map();
let a2uCreated = 0;
let forcedOngoing = null;
const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const url = req.url ?? "";
  if (url === "/v2/me") {
    const m = /^Bearer pi-(good|wallet|expired|unscoped|unavailable)-([a-z0-9]+)$/.exec(req.headers.authorization ?? "");
    if (!m) return json(res, 401, {error:"invalid"});
    const [,kind,uid] = m;
    if (kind === "unavailable") return json(res, 503, {error:"temporarily_offline"});
    const credentials = kind === "unscoped" ? undefined : {
      scopes: kind === "good" ? ["username","payments"] : ["username","payments","wallet_address"],
      valid_until: {iso8601:new Date(Date.now() + (kind === "expired" ? -60000 : 60000)).toISOString()},
    };
    return json(res, 200, {uid, username:"pioneer_"+uid, credentials});
  }
  if (url === "/appstudio/login" && req.method === "POST") {
    let tok = ""; try { tok = JSON.parse(body).accessToken ?? ""; } catch {}
    const m = /^studio-good-([a-z0-9]+)$/.exec(tok);
    return m ? json(res, 200, { sessionToken: "s-" + m[1], user: { uid: "studio-" + m[1], username: `studio_${m[1]}` } }) : json(res, 401, { error: "invalid" });
  }
  if (url === "/__ongoing" && req.method === "POST") { forcedOngoing = JSON.parse(body).identifier; return json(res, 200, {ok:true}); }
  if (url === "/__seed" && req.method === "POST") { const p = JSON.parse(body); payments.set(p.identifier, { direction: "user_to_app", network: "Pi Network", ...p }); return json(res, 200, { ok: true }); }
  const ad = /^\/v2\/ads_network\/status\/([A-Za-z0-9_-]+)$/.exec(url);
  if (ad) {
    if (req.headers.authorization !== "Key test-pi-key") return json(res, 401, { error: "bad key" });
    return json(res, 200, { identifier: ad[1], mediator_ack_status: ad[1].startsWith("ad-good") ? "granted" : "not_granted" });
  }
  if (url === "/v2/payments" && req.method === "POST") {
    if (req.headers.authorization !== "Key test-pi-key") return json(res, 401, { error: "bad key" });
    const { payment } = JSON.parse(body || "{}");
    if (forcedOngoing) return json(res,400,{error:"ongoing_payment_found",error_message:"Complete ongoing payment first",payment:payments.get(forcedOngoing)});
    const id = `a2u-${payments.size + 1}`;
    const p = { identifier: id, user_uid: payment.uid, amount: payment.amount, memo: payment.memo, metadata: payment.metadata,
      to_address: "GTESTRECIPIENT" + (payment.uid.startsWith("giftdup") ? "SHARED" : payment.uid.toUpperCase().replace(/[^A-Z0-9]/g, "")), status: {}, transaction: null, direction: "app_to_user", network: payment.uid === "giftmainnet" ? "Pi Network" : "Pi Testnet" };
    payments.set(id, p); a2uCreated++;
    return json(res, 200, p);
  }
  if (url === "/__a2u_count") return json(res, 200, { created: a2uCreated });
  const cx = /^\/__cancel\/([A-Za-z0-9_-]+)$/.exec(url);
  if (cx) { const p = payments.get(cx[1]); if (p) p.status = { ...p.status, cancelled: true }; return json(res, 200, { ok: !!p }); }
  const pm = /^\/v2\/payments\/([A-Za-z0-9_-]+)(?:\/(approve|complete|cancel))?$/.exec(url);
  if (pm) {
    const p0 = payments.get(pm[1]);
    // A payment seeded with appKey belongs to another Pi app (App Studio): only its key can see it.
    if (req.headers.authorization !== `Key ${p0?.appKey ?? "test-pi-key"}`) return json(res, 401, { error: "bad key" });
    const p = p0; if (!p) return json(res, 404, { error: "not found" });
    p.status ??= {};
    if (pm[2] === "approve") p.status.developer_approved = true;
    if (pm[2] === "complete") { p.status.developer_completed = true; p.status.transaction_verified = true; p.transaction = { txid: JSON.parse(body || "{}").txid, verified: true }; }
    if (pm[2] === "cancel") p.status.cancelled = true;
    return json(res, 200, p);
  }
  json(res, 404, { error: "unknown" });
}).listen(3999, () => console.log("pi mock on 3999"));
