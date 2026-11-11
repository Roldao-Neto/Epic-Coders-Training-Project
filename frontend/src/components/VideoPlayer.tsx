import { httpUrl } from '@/components/httpUrl'
import { Icon } from '@/components/Icon'
import { youTubeEmbedUrl, youTubeId } from '@/components/youtube'
import { ptBR } from '@/i18n/pt-BR'

type VideoPlayerProps = { url: string; title: string }

const embedSandbox = 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox'

export function VideoPlayer({ url, title }: VideoPlayerProps) {
  const id = youTubeId(url)
  if (id !== null) {
    return (
      <div className="ec-player" role="region" aria-label={ptBR.player.region(title)}>
        <iframe
          src={youTubeEmbedUrl(id)}
          title={title}
          allow="encrypted-media; picture-in-picture"
          allowFullScreen
          sandbox={embedSandbox}
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      </div>
    )
  }

  const externalUrl = httpUrl(url)
  return (
    <div className="ec-player">
      {externalUrl === null ? (
        <span>{ptBR.player.unavailable}</span>
      ) : (
        <a className="ec-btn ec-btn--secondary" href={externalUrl} target="_blank" rel="noopener noreferrer">
          <span>{ptBR.player.openExternal}</span>
          <Icon name="external" size="sm" />
          <span className="ec-sr">{ptBR.player.newTab}</span>
        </a>
      )}
    </div>
  )
}
