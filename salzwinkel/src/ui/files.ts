/** Datei speichern: normaler Browser-Download, in eingebetteten Seiten über deren Speicherdialog. */
interface Host { use?: (n: string) => Promise<{ save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null> }

export type SaveResult = 'ok' | 'abgelehnt' | 'nicht möglich'
export async function saveFile(filename: string, data: Blob): Promise<SaveResult> {
  const host = (window as { claude?: Host }).claude
  if (host?.use) {
    const d = await Promise.race([host.use('downloads').catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 5000))])
    if (!d) return 'nicht möglich'
    try {
      await d.save({ filename, data })
      return 'ok'
    } catch (e) {
      return (e as { code?: string }).code === 'declined' ? 'abgelehnt' : 'nicht möglich'
    }
  }
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return 'ok'
}
export const slug = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stadt'
