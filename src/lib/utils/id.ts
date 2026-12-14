/**
 * Local identifier for a download job.
 *
 * Not a security token — it names a row and a temporary directory. Uses
 * `crypto.randomUUID` when the runtime provides it and falls back to a
 * RFC 4122 v4-shaped value otherwise.
 */

type CryptoLike = { randomUUID?: () => string };

export function createJobId(): string {
  const cryptoObject = (globalThis as { crypto?: CryptoLike }).crypto;
  if (cryptoObject && typeof cryptoObject.randomUUID === 'function') {
    return cryptoObject.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = (Math.random() * 16) | 0;
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
