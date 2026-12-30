// IPv4 maths shared by the subnet lab.
export const ipToInt = (ip: string): number => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
export const intToIp = (n: number): string => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
export function subnet(ip: string, prefix: number) {
  const size = 2 ** (32 - prefix);
  const net = Math.floor(ipToInt(ip) / size) * size;
  return {
    network: intToIp(net), broadcast: intToIp(net + size - 1), mask: intToIp(2 ** 32 - size),
    first: intToIp(net + 1), last: intToIp(net + size - 2), hosts: size - 2,
  };
}
export const validIp = (s: string) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every((o) => Number(o) <= 255);
