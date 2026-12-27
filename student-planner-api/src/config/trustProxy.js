import { BlockList, isIP } from "node:net";

// Render appends to X-Forwarded-For, so everything left of the real client can be forged:
//   <anything the client sent>, client, Cloudflare edge, Render internal (10.x)
// Never use `trust proxy: true`; it would believe the forged entries.

// https://www.cloudflare.com/ips/ - an address missing here is treated as a client, which
// makes users share a limit rather than letting anyone avoid one.
const cloudflare = blockList([
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18",
  "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17",
  "162.158.0.0/15", "104.16.0.0/13", "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32", "2405:8100::/32",
  "2a06:98c0::/29", "2c0f:f248::/32",
]);
const internal = blockList([
  "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8", "::1/128", "fc00::/7",
]);

function blockList(cidrs) {
  const list = new BlockList();
  for (const cidr of cidrs) {
    const [address, prefix] = cidr.split("/");
    list.addSubnet(address, Number(prefix), isIP(address) === 6 ? "ipv6" : "ipv4");
  }
  return list;
}

function includes(list, value) {
  const address = value.replace(/^::ffff:(?=\d+\.)/i, "");
  const version = isIP(address);
  return version !== 0 && list.check(address, version === 6 ? "ipv6" : "ipv4");
}

/**
 * Express calls this synchronously for each hop, starting at the socket (index 0) and moving
 * towards the client, and stops at the first untrusted address.
 *
 * A Cloudflare address is trusted only when a Render internal proxy reported it. The address
 * Cloudflare reports is therefore always the client, even if it is itself in a Cloudflare range
 * (WARP users), so it cannot be skipped in favour of a forged entry.
 */
export function createRenderTrustProxy() {
  let reportedByInternalProxy = false;
  return function trustRenderProxy(address, hop) {
    // Render services are reachable only through Render's own proxy.
    const isInternal = hop === 0 || includes(internal, address);
    const trusted = isInternal || (reportedByInternalProxy && includes(cloudflare, address));
    reportedByInternalProxy = isInternal;
    return trusted;
  };
}
