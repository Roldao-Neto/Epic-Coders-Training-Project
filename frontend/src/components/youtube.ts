const videoIdPattern = /^[A-Za-z0-9_-]{11}$/
const youTubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const embedHosts = new Set([...youTubeHosts, 'youtube-nocookie.com', 'www.youtube-nocookie.com'])
const shortLinkHost = 'youtu.be'

function parseUrl(text: string): URL | null {
  try {
    const url = new URL(text.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null
  } catch {
    return null
  }
}

function candidateId(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)
  if (host === shortLinkHost) return segments.length === 1 ? segments[0] : null
  if (youTubeHosts.has(host) && url.pathname === '/watch') return url.searchParams.get('v')
  if (segments.length !== 2) return null
  if (embedHosts.has(host) && segments[0] === 'embed') return segments[1]
  if (youTubeHosts.has(host) && segments[0] === 'shorts') return segments[1]
  return null
}

export function youTubeId(text: string): string | null {
  const url = parseUrl(text)
  if (!url || url.username || url.password || url.port) return null
  const id = candidateId(url)
  return id !== null && videoIdPattern.test(id) ? id : null
}

export function youTubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`
}
