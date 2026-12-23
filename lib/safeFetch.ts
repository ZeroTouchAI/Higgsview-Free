// Fetches a web page a user typed in (page-brief) without letting them reach our own network (SSRF): the address is
// checked at connect time, on every redirect, so a public name pointing at a private IP is refused too.
import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["64:ff9b::", 96], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) blocked.addSubnet(net, bits, "ipv6");
export const isPrivateAddress = (ip: string) => blocked.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");

const REFUSED = "That address can't be read.";
const publicLookup: LookupFunction = (host, opts, cb) =>
  lookup(host, { ...opts, all: true }, (err, found) => {
    if (err) return cb(err, "", 0);
    if (!found.length || found.some((a) => isPrivateAddress(a.address))) return cb(new Error(REFUSED), "", 0);
    if (opts.all) cb(null, found); else cb(null, found[0].address, found[0].family);
  });

export async function fetchPage(link: string, maxBytes = 2_000_000, hops = 5): Promise<string> {
  const url = new URL(link);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port))) throw new Error(REFUSED);
  if (isIP(host) && isPrivateAddress(host)) throw new Error(REFUSED); // IP literals never reach the lookup
  const r = await new Promise<{ next?: string; html?: string }>((ok, fail) => {
    const req = (url.protocol === "https:" ? https : http).get(url, {
      lookup: publicLookup, signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "Mozilla/5.0 (Higgsview)", Accept: "text/html,*/*", "Accept-Encoding": "identity" },
    }, (res) => {
      if (res.statusCode! >= 300 && res.statusCode! < 400 && res.headers.location) { res.destroy(); return ok({ next: new URL(res.headers.location, url).href }); }
      const parts: Buffer[] = [];
      let size = 0;
      const done = () => ok({ html: Buffer.concat(parts).toString("utf8") });
      res.on("data", (c: Buffer) => { parts.push(c); if ((size += c.length) >= maxBytes) { done(); res.destroy(); } });
      res.on("end", done).on("error", fail);
    });
    req.on("error", fail);
  });
  if (r.next === undefined) return r.html ?? "";
  if (!hops) throw new Error("Too many redirects");
  return fetchPage(r.next, maxBytes, hops - 1);
}
