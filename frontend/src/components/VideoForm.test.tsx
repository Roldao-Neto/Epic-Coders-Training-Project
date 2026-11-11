import { fireEvent, screen, waitFor } from '@testing-library/react'
import { ApiError } from '@/api/http'
import { VideoForm, videoTitleMaxLength, type VideoFormValues } from '@/components/VideoForm'
import { ptBR } from '@/i18n/pt-BR'
import { renderWithProviders } from '@/test/renderWithProviders'

const labels = ptBR.videoForm
const messages = labels.validation
const options = [
  { id: 3, label: 'Grafos', depth: 0 },
  { id: 7, label: 'Grafos › Busca em largura e profundidade', depth: 1 },
]

type RenderOptions = Partial<Parameters<typeof VideoForm>[0]>

function renderForm(props: RenderOptions = {}) {
  const onSubmit = vi.fn<(values: VideoFormValues) => void>()
  const onCancel = vi.fn()
  renderWithProviders(
    <VideoForm roadmapOptions={options} submitLabel="Enviar" onSubmit={onSubmit} onCancel={onCancel} {...props} />,
  )
  return { onSubmit, onCancel }
}

const field = (label: string) => screen.getByLabelText(label)
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

function errorOf(input: HTMLElement): string | null {
  return input.closest('.ec-field')?.querySelector('.ec-error')?.textContent ?? null
}

function fillValid() {
  type(labels.urlLabel, '  https://youtu.be/dQw4w9WgXcQ  ')
  type(labels.titleLabel, '  Bipartição de grafos com BFS  ')
  type(labels.durationLabel, '11:20')
  fireEvent.change(field(labels.roadmapLabel), { target: { value: '7' } })
}

test('an empty submit flags every required field with aria-invalid and a linked error', async () => {
  const { onSubmit } = renderForm()
  submit()

  await waitFor(() => expect(errorOf(field(labels.urlLabel))).toBe(messages.urlRequired))
  expect(errorOf(field(labels.titleLabel))).toBe(messages.titleRequired)
  expect(errorOf(field(labels.durationLabel))).toBe(messages.durationFormat)
  expect(errorOf(field(labels.roadmapLabel))).toBe(messages.roadmapRequired)
  for (const label of [labels.urlLabel, labels.titleLabel, labels.durationLabel, labels.roadmapLabel]) {
    const input = field(label)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const errorId = input.closest('.ec-field')?.querySelector('.ec-error')?.id
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(errorId)
  }
  expect(onSubmit).not.toHaveBeenCalled()
})

test('the URL hint is linked and only YouTube links are accepted', async () => {
  renderForm()
  const url = field(labels.urlLabel)
  expect(url).toHaveClass('ec-input', 'ec-input--mono')
  expect(url).toHaveAccessibleDescription(labels.urlHint)

  for (const rejected of ['https://vimeo.com/123456', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'nada']) {
    type(labels.urlLabel, rejected)
    submit()
    await waitFor(() => expect(errorOf(url)).toBe(messages.youTubeOnly))
  }
})

test('the title is required after trimming and limited to 200 characters', async () => {
  renderForm()
  type(labels.titleLabel, '   ')
  submit()
  await waitFor(() => expect(errorOf(field(labels.titleLabel))).toBe(messages.titleRequired))

  type(labels.titleLabel, 'a'.repeat(videoTitleMaxLength + 1))
  submit()
  await waitFor(() => expect(errorOf(field(labels.titleLabel))).toBe(messages.tooLong(videoTitleMaxLength)))
})

test('the duration must be mm:ss or h:mm:ss and at most 24 hours', async () => {
  renderForm()
  const duration = field(labels.durationLabel)
  expect(duration).toHaveClass('ec-input--mono')

  type(labels.durationLabel, '11:2')
  submit()
  await waitFor(() => expect(errorOf(duration)).toBe(messages.durationFormat))

  type(labels.durationLabel, '24:00:01')
  submit()
  await waitFor(() => expect(errorOf(duration)).toBe(messages.durationTooLong))
})

test('a valid form submits the trimmed values with the duration in seconds and the roadmap id', async () => {
  const { onSubmit } = renderForm()
  fillValid()
  type(labels.durationLabel, '1:02:03')
  submit()

  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  expect(onSubmit).toHaveBeenCalledWith({
    url: 'https://youtu.be/dQw4w9WgXcQ',
    title: 'Bipartição de grafos com BFS',
    durationSeconds: 3723,
    roadmapId: 7,
  })
})

test('the roadmap select lists the options after a placeholder and accepts a preselection', () => {
  renderForm({ initialValues: { roadmapId: 7 } })
  const select = field(labels.roadmapLabel)
  expect(select).toHaveValue('7')
  expect(Array.from(select.querySelectorAll('option')).map((option) => option.textContent)).toEqual([
    labels.roadmapPlaceholder,
    ...options.map((option) => option.label),
  ])
})

test('without roadmap options there is no roadmap field and the prefilled values submit as is', async () => {
  const { onSubmit } = renderForm({
    roadmapOptions: undefined,
    initialValues: { url: 'https://youtu.be/dQw4w9WgXcQ', title: 'BFS', durationSeconds: 680 },
  })
  expect(screen.queryByLabelText(labels.roadmapLabel)).toBeNull()
  expect(field(labels.durationLabel)).toHaveValue('11:20')
  submit()

  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  expect(onSubmit).toHaveBeenCalledWith({
    url: 'https://youtu.be/dQw4w9WgXcQ',
    title: 'BFS',
    durationSeconds: 680,
    roadmapId: null,
  })
})

test('the API detail shows in an inline danger alert and cancel calls back', () => {
  const error = new ApiError(400, 'Bad Request', 'Title is required.')
  const { onCancel } = renderForm({ error })
  const alert = screen.getByRole('alert')
  expect(alert).toHaveClass('ec-alert', 'ec-b-danger')
  expect(alert).toHaveTextContent('Title is required.')

  fireEvent.click(screen.getByRole('button', { name: labels.cancel }))
  expect(onCancel).toHaveBeenCalledTimes(1)
})

test('a pending form marks the submit busy and ignores another submit', async () => {
  const { onSubmit } = renderForm({ pending: true })
  fillValid()
  const button = screen.getByRole('button', { name: 'Enviar' })
  expect(button).toHaveAttribute('aria-busy', 'true')
  submit()
  await waitFor(() => expect(field(labels.urlLabel)).not.toHaveAttribute('aria-invalid'))
  expect(onSubmit).not.toHaveBeenCalled()
})
