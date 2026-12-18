/** One short line for the crash screen: what went wrong, without the stack trace. */
export function errorSummary(error: unknown): string {
  let raw: string
  if (error instanceof Error) raw = error.message.trim() ? `${error.name}: ${error.message}` : error.name
  else raw = String(error ?? '')
  const line = raw.split(/\r?\n/)[0].trim()
  if (!line) return 'Error'
  return line.length > 200 ? `${line.slice(0, 197)}...` : line
}
