import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 16384;
const KEY_LEN = 64;

function derive(password: string, salt: Buffer, n: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LEN, { N: n }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

// Format: scrypt$N$salt$hash (salt and hash are base64url)
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N);
  return `scrypt$${N}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, n, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !n || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), Number(n));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
