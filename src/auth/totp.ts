export function isValidTotpProvisioningUri(value: unknown): value is string {
  if (typeof value !== 'string') return false;

  try {
    const match = /^otpauth:\/\/totp\/([^?#]+)\?([^#]+)$/.exec(value);
    if (!match) return false;

    const params = new URLSearchParams(match[2]);
    return Boolean(decodeURIComponent(match[1]))
      && Boolean(params.get('secret'))
      && !params.has('counter');
  } catch {
    return false;
  }
}
