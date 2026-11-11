import { youTubeEmbedUrl, youTubeId } from '@/components/youtube'

const id = 'dQw4w9WgXcQ'

test.each([
  `https://www.youtube.com/watch?v=${id}`,
  `https://youtube.com/watch?v=${id}&t=42s`,
  `https://m.youtube.com/watch?list=abc&v=${id}`,
  `http://www.youtube.com/watch?v=${id}`,
  `https://youtu.be/${id}`,
  `https://youtu.be/${id}?si=share`,
  `https://www.youtube.com/embed/${id}`,
  `https://www.youtube-nocookie.com/embed/${id}`,
  `https://www.youtube.com/shorts/${id}`,
  ` https://YOUTU.BE/${id} `,
])('extracts the id from %s', (url) => {
  expect(youTubeId(url)).toBe(id)
})

test.each([
  '',
  'not a url',
  `www.youtube.com/watch?v=${id}`,
  `javascript:alert(1)//youtu.be/${id}`,
  `ftp://youtu.be/${id}`,
  `https://youtube.com.evil.com/watch?v=${id}`,
  `https://evilyoutube.com/watch?v=${id}`,
  `https://vimeo.com/${id}`,
  `https://www.youtube.com/watch?v=short`,
  `https://www.youtube.com/watch?v=${id}x`,
  `https://www.youtube.com/watch?v=<script>`,
  `https://www.youtube.com/watch`,
  `https://www.youtube.com/channel/${id}`,
  `https://www.youtube.com/embed/${id}/extra`,
  `https://youtu.be/`,
  `https://user:pass@youtu.be/${id}`,
  `https://youtu.be:8443/${id}`,
  `https://youtube-nocookie.com/shorts/${id}`,
])('rejects %s', (url) => {
  expect(youTubeId(url)).toBeNull()
})

test('builds the privacy-enhanced embed URL', () => {
  expect(youTubeEmbedUrl(id)).toBe(`https://www.youtube-nocookie.com/embed/${id}`)
})
