/** Pure helper: pre-fill EA input defaults so the user only downloads and compiles. */

export function prefillEaSource(
  source: string,
  origin: string,
  apiKey: string,
  accountLabel: string,
): string {
  return source
    .replace(/input string InpApiBaseUrl\s*=\s*"[^"]*"/, `input string InpApiBaseUrl      = "${origin}"`)
    .replace(/input string InpApiKey\s*=\s*"[^"]*"/, `input string InpApiKey          = "${apiKey}"`)
    .replace(/input string InpAccountLabel\s*=\s*"[^"]*"/, `input string InpAccountLabel    = "${accountLabel}"`);
}
