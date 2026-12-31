import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

// This server fetches addresses that strangers type in, so it must never reach private networks.
const blocked = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) blocked.addSubnet(net, bits, 'ipv4');
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]] as const) blocked.addSubnet(net, bits, 'ipv6');

export function isPublic(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !blocked.check(ip, 'ipv4');
  // Only global unicast is allowed. That also shuts out loopback, link-local and IPv4-mapped addresses.
  return version === 6 && publicV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

export class FetchError extends Error {}
const MAX_BYTES = 1_500_000;
export type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;
export interface Answer { status: number; location?: string; type: string; body: string }
export type Get = (url: URL, address: { address: string; family: number }) => Promise<Answer>;

/** Connects to the address that was checked, so a second DNS answer cannot swap in a private one. */
const get: Get = (url, { address, family }) => new Promise((done, fail) => {
  const lib = url.protocol === 'https:' ? https : http;
  const req = lib.get(url, {
    timeout: 8000, headers: { 'User-Agent': 'Specwright/1.0 (test generator)', Accept: 'text/html' },
    lookup: (_host, options, callback) => { if (options.all) callback(null, [{ address, family }]); else callback(null, address, family); },
  }, (res) => {
    const chunks: Buffer[] = [];
    let size = 0;
    res.on('data', (chunk: Buffer) => { size += chunk.length; if (size > MAX_BYTES) req.destroy(new FetchError('That page is too large (over 1.5 MB)')); else chunks.push(chunk); });
    res.on('end', () => done({ status: res.statusCode ?? 0, location: res.headers.location, type: res.headers['content-type'] ?? '', body: Buffer.concat(chunks).toString('utf8') }));
    res.on('error', fail);
  });
  const timer = setTimeout(() => req.destroy(new FetchError('That page took too long to answer')), 12_000);
  req.on('timeout', () => req.destroy(new FetchError('That page took too long to answer')));
  req.on('error', fail).on('close', () => clearTimeout(timer));
});

export async function fetchPage(input: string, resolve: Resolve = (host) => lookup(host, { all: true }), send: Get = get): Promise<{ url: string; html: string }> {
  let url: URL;
  try { url = new URL(/^[a-z]+:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`); } catch { throw new FetchError('That is not a valid web address'); }
  for (let hop = 0; hop < 5; hop++) {
    if (!/^https?:$/.test(url.protocol)) throw new FetchError('Only http and https addresses work');
    if (url.port || url.username || url.password) throw new FetchError('Addresses with a port or a login are not allowed');
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolve(host).catch(() => { throw new FetchError('That site could not be found'); });
    if (!addresses.length || !addresses.every((a) => isPublic(a.address))) throw new FetchError('That address is not on the public internet');
    const answer = await send(url, addresses[0]!).catch((e) => { throw e instanceof FetchError ? e : new FetchError('That site did not answer'); });
    if (answer.status >= 300 && answer.status < 400 && answer.location) { url = new URL(answer.location, url); continue; }
    if (answer.status >= 400) throw new FetchError(`That site answered with an error (${answer.status})`);
    if (!/html/i.test(answer.type)) throw new FetchError('That address is not a web page');
    return { url: url.href, html: answer.body };
  }
  throw new FetchError('That address redirects too many times');
}
