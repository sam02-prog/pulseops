import dns from 'node:dns/promises';
import net from 'node:net';

function blocked(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

export function isPrivateOrReservedIPv4(ip) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;

  if (a === 0 || a === 10 || a === 127) return true; // 0/8, 10/8, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0/24, TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking 198.18/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast / reserved / broadcast
  return false;
}

function parseIPv6Groups(ip) {
  let s = String(ip).toLowerCase().split('%')[0];

  // Embedded IPv4 tail, e.g. ::ffff:127.0.0.1
  const v4Tail = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Tail) {
    const p = v4Tail[2].split('.').map(Number);
    if (p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    s = `${v4Tail[1]}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }

  const halves = s.split('::');
  if (halves.length > 2) return null;

  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];

  let groups;
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 0) return null;
    groups = [...head, ...Array(fill).fill('0'), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;

  const parsed = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  if (parsed.some(Number.isNaN)) return null;
  return parsed;
}

export function isPrivateOrReservedIPv6(ip) {
  const g = parseIPv6Groups(ip);
  if (!g) return true; // unparsable -> block

  const allZeroPrefix = g.slice(0, 5).every((x) => x === 0);

  // :: and ::1
  if (g.every((x) => x === 0)) return true;
  if (allZeroPrefix && g[5] === 0 && g[6] === 0 && g[7] === 1) return true;

  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d)
  if (allZeroPrefix && (g[5] === 0xffff || g[5] === 0)) {
    const v4 = `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    if (isPrivateOrReservedIPv4(v4)) return true;
  }

  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast ff00::/8
  if (g[0] === 0x64 && g[1] === 0xff9b) return true; // NAT64 64:ff9b::/96
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentation 2001:db8::/32

  return false;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'metadata.google.internal',
  'metadata',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan'];

export function isBlockedHostname(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  return BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isPrivateOrReservedIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIPv4(ip);
  if (version === 6) return isPrivateOrReservedIPv6(ip);
  return true;
}

/**
 * Validate a user-supplied URL and block SSRF targets.
 * Allows only http/https. Blocks localhost, private/internal IP ranges,
 * link-local/metadata addresses and hostnames that resolve to them.
 */
export async function assertSafeExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl).trim());
  } catch {
    throw blocked('Invalid URL format');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw blocked('Only HTTP and HTTPS URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw blocked('URLs with embedded credentials are not allowed');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');

  if (isBlockedHostname(hostname)) {
    throw blocked('Local or internal hostnames are blocked');
  }

  const ipType = net.isIP(hostname);
  if (ipType === 4 && isPrivateOrReservedIPv4(hostname)) {
    throw blocked('Private or reserved IPv4 addresses are blocked');
  }
  if (ipType === 6 && isPrivateOrReservedIPv6(hostname)) {
    throw blocked('Private or reserved IPv6 addresses are blocked');
  }

  if (ipType === 0) {
    let records;
    try {
      records = await dns.lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw blocked('Unable to resolve target hostname');
    }
    if (!records.length) {
      throw blocked('Unable to resolve target hostname');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw blocked('Target domain resolves to a restricted IP');
      }
    }
  }

  return parsed.toString();
}
