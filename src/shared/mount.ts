/** Splits a mount spec `HOST[:TARGET][:ro]` into its host path, optional sandbox target and read-only flag. */
export function splitMountSpec(spec: string, win?: boolean): { host: string; target: string | null; ro: boolean } {
  let s = spec.trim()
  const ro = /:ro$/i.test(s)
  if (ro) s = s.slice(0, -3)
  const isWin = win ?? /^[A-Za-z]:/.test(s)
  const idx = s.lastIndexOf(':/')
  // On Windows the drive letter's colon (C:/) is not a target separator.
  if (idx > (isWin ? 2 : 0)) return { host: s.slice(0, idx), target: s.slice(idx + 1), ro }
  return { host: s, target: null, ro }
}
