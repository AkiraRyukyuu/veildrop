import bs58 from "bs58";

export const toB64 = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

export const hexToBytes = (hex: string): Uint8Array<ArrayBuffer> => {
  const h = hex.replace(/^0x/, "");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export const bytesToHex = (bytes: Uint8Array): `0x${string}` => {
  let s = "0x";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s as `0x${string}`;
};

/** Lowercase hex without 0x, used to compare nullifier tags. */
export const normHex = (hex: string) => hex.toLowerCase().replace(/^0x/, "");

export const randomSeed = (): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(32));

export const encodeSeed = (seed: Uint8Array) => bs58.encode(seed);

export function decodeSeed(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const raw = bs58.decode(decodeURIComponent(value));
    if (raw.length !== 32) return null;
    return new Uint8Array(raw);
  } catch {
    return null;
  }
}

/** JSON replacer that turns bigint into decimal strings (what the backend expects). */
export const bigintReplacer = (_k: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);

export function shortAddr(value: string, head = 8, tail = 6) {
  if (value.length <= head + tail + 1) return value;
  return value.slice(0, head) + "…" + value.slice(-tail);
}

export function parseUnits(value: string, decimals: number): bigint {
  const v = value.trim();
  if (!/^\d*(\.\d*)?$/.test(v) || v === "" || v === ".") throw new Error("Enter a valid amount");
  const [whole, frac = ""] = v.split(".");
  if (frac.length > decimals) throw new Error("Too many decimal places");
  return BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt((frac + "0".repeat(decimals)).slice(0, decimals) || "0");
}

export function formatUnits(value: bigint, decimals: number, maxFrac = 4): string {
  const neg = value < 0n;
  const v = neg ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  let frac = (v % base).toString().padStart(decimals, "0").slice(0, maxFrac).replace(/0+$/, "");
  if (frac === "" && v % base !== 0n && whole === 0n) frac = "0".repeat(maxFrac - 1) + "1";
  return (neg ? "-" : "") + whole.toLocaleString("en-US") + (frac ? "." + frac : "");
}
