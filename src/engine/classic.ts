// Toy and classical cryptography, for learning only. Never use any of this to protect real data.
export function caesar(s: string, k: number): string {
  return s.replace(/[a-z]/gi, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((((c.charCodeAt(0) - base + k) % 26) + 26) % 26) + base);
  });
}
export function vigenere(s: string, key: string, dir: 1 | -1): string {
  const ks = [...key.toUpperCase()].filter((c) => /[A-Z]/.test(c)).map((c) => c.charCodeAt(0) - 65);
  if (!ks.length) return s;
  let i = 0;
  return s.replace(/[a-z]/gi, (c) => caesar(c, dir * ks[i++ % ks.length]));
}
export const toBase64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
export const fromBase64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0)));
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export function xorHex(s: string, key: string): string {
  const a = new TextEncoder().encode(s), k = new TextEncoder().encode(key);
  return k.length ? toHex(a.map((x, i) => x ^ k[i % k.length])) : toHex(a);
}
export function unxorHex(hex: string, key: string): string {
  const clean = hex.replace(/\s/g, '');
  if (!/^([0-9a-f]{2})*$/i.test(clean)) throw new Error('Not hexadecimal');
  const a = Uint8Array.from(clean.match(/../g) ?? [], (x) => parseInt(x, 16)), k = new TextEncoder().encode(key);
  return new TextDecoder().decode(k.length ? a.map((x, i) => x ^ k[i % k.length]) : a);
}
export function modpow(b: number, e: number, m: number): number {
  let r = 1n, x = BigInt(b) % BigInt(m);
  for (let n = BigInt(e); n > 0n; n >>= 1n) {
    if (n & 1n) r = (r * x) % BigInt(m);
    x = (x * x) % BigInt(m);
  }
  return Number(r % BigInt(m));
}
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export function modinv(a: number, m: number): number {
  let [r0, r1, s0, s1] = [a, m, 1, 0];
  while (r1) {
    const q = Math.floor(r0 / r1);
    [r0, r1, s0, s1] = [r1, r0 - q * r1, s1, s0 - q * s1];
  }
  return ((s0 % m) + m) % m;
}
export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}
export async function sha(alg: string, data: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest(alg, new TextEncoder().encode(data))));
}
