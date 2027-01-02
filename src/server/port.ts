/** The port from the PORT variable. Compose files often pass an unset variable on as an empty one. */
export function readPort(value: string | undefined): number {
  if (!value?.trim()) return 3000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a number from 1 to 65535, not "${value}"`);
  }
  return port;
}
