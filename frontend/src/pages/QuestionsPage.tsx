import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { listQuestions } from '@/api/questions'
import { queryKeys } from '@/api/queryKeys'
import type { Question } from '@/api/types'
import { getMyProfile } from '@/api/users'
import { useSession } from '@/auth/session'
import { ApiErrorState } from '@/components/ApiErrorState'
import { QuestionKindBadges } from '@/components/Badges'
import { gap } from '@/components/gap'
import { Icon, type IconName } from '@/components/Icon'
import { LoadingList } from '@/components/LoadingList'
import { PageState } from '@/components/PageState'
import {
  filterQuestions,
  noQuestionFilters,
  questionChips,
  type QuestionChip,
  type QuestionFilters,
} from '@/components/questionFilters'
import { newQuestionPath, questionPath } from '@/components/paths'
import { questionOrigin, questionStatusOf, type QuestionStatus } from '@/components/questionStatus'
import { Verdict } from '@/components/Verdict'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.questions

const chipIcons: Record<QuestionChip, IconName> = { authored: 'questions', recommended: 'external', withVideo: 'video' }

export function QuestionsPage() {
  const sessionQuery = useSession()
  const questionsQuery = useQuery({ queryKey: queryKeys.questions, queryFn: listQuestions })
  const profileQuery = useQuery({
    queryKey: queryKeys.myProfile,
    queryFn: getMyProfile,
    enabled: sessionQuery.data?.role === 'user',
  })
  const [filters, setFilters] = useState<QuestionFilters>(noQuestionFilters)

  const profile = profileQuery.data
  const statusOf = (question: Question) => (profile ? questionStatusOf(profile, question.id) : null)

  return (
    <>
      <div className="ec-page-head">
        <div className="ec-grow">
          <h1 className="ec-h1">{labels.title}</h1>
          <p className="ec-lead">{labels.lead}</p>
        </div>
        <div className="ec-row ec-wrap ec-actions" style={gap(8)}>
          <Link className="ec-btn ec-btn--primary" to={newQuestionPath}>
            <Icon name="plus" />
            <span>{labels.newQuestion}</span>
          </Link>
        </div>
      </div>
      <FilterBar filters={filters} onChange={setFilters} />
      {questionsQuery.isPending ? (
        <LoadingList />
      ) : questionsQuery.isError ? (
        <ApiErrorState
          error={questionsQuery.error}
          title={labels.loadError}
          onRetry={() => void questionsQuery.refetch()}
        />
      ) : (
        <QuestionResults
          questions={questionsQuery.data}
          filters={filters}
          statusOf={statusOf}
          onClear={() => setFilters(noQuestionFilters)}
        />
      )}
    </>
  )
}

type FilterBarProps = { filters: QuestionFilters; onChange: (filters: QuestionFilters) => void }

function FilterBar({ filters, onChange }: FilterBarProps) {
  return (
    <div className="ec-row ec-wrap" style={{ ...gap(12), marginBottom: 16 }}>
      <div className="ec-search ec-grow" style={{ minWidth: 220 }}>
        <Icon name="search" />
        <input
          className="ec-input"
          type="search"
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchLabel}
          value={filters.search}
          onChange={(event) => onChange({ ...filters, search: event.target.value })}
        />
      </div>
      <div className="ec-seg" role="group" aria-label={labels.filtersLabel}>
        {questionChips.map((chip) => (
          <button
            key={chip}
            className="ec-chip"
            type="button"
            aria-pressed={filters[chip]}
            onClick={() => onChange({ ...filters, [chip]: !filters[chip] })}
          >
            <Icon name={chipIcons[chip]} />
            {labels[chip]}
          </button>
        ))}
      </div>
    </div>
  )
}

type QuestionResultsProps = {
  questions: Question[]
  filters: QuestionFilters
  statusOf: (question: Question) => QuestionStatus | null
  onClear: () => void
}

function QuestionResults({ questions, filters, statusOf, onClear }: QuestionResultsProps) {
  if (questions.length === 0) {
    return <PageState variant="empty" title={labels.empty.title} text={labels.empty.text} />
  }
  const shown = filterQuestions(questions, filters)
  const activeChips = questionChips.filter((chip) => filters[chip]).map((chip) => labels[chip])
  const countText = labels.count(shown.length, questions.length)
  return (
    <>
      <p className="ec-cap ec-subtle" style={{ marginBottom: 8 }} aria-live="polite">
        {activeChips.length > 0 ? countText + labels.activeFilters(activeChips) : countText}
      </p>
      {shown.length === 0 ? (
        <PageState
          variant="empty"
          title={labels.noMatches.title}
          text={labels.noMatches.text}
          action={
            <button className="ec-btn ec-btn--secondary" type="button" onClick={onClear}>
              <span>{labels.noMatches.clear}</span>
            </button>
          }
        />
      ) : (
        <ul className="ec-list">
          {shown.map((question) => (
            <QuestionRow key={question.id} question={question} status={statusOf(question)} />
          ))}
        </ul>
      )}
    </>
  )
}

type QuestionRowProps = { question: Question; status: QuestionStatus | null }

function QuestionRow({ question, status }: QuestionRowProps) {
  return (
    <li>
      <Link className="ec-li app-question-row" to={questionPath(question.id)}>
        <span className="ec-li__body">
          <span className="ec-li__title">{question.title}</span>
          <span className="ec-row ec-wrap" style={{ ...gap(6), marginTop: 4 }}>
            <QuestionKindBadges question={question} />
            <span className="ec-mono ec-subtle">{questionOrigin(question)}</span>
          </span>
        </span>
        {status && <QuestionStatusLabel status={status} />}
        <span className="ec-row ec-mono ec-muted app-question-likes" style={gap(4)}>
          <Icon name="thumbsUp" size="sm" />
          {question.likes}
          <span className="ec-sr">{ptBR.reactions.likesSuffix}</span>
        </span>
      </Link>
    </li>
  )
}

function QuestionStatusLabel({ status }: { status: QuestionStatus }) {
  const verdict = status.kind === 'solved' ? 'Accepted' : status.kind === 'tried' ? status.lastVerdict : null
  const text = status.kind === 'solved' ? labels.solved : status.kind === 'tried' ? labels.tried : labels.untried
  return (
    <span className="ec-row app-question-status" style={gap(6)}>
      <span className="ec-cap ec-muted">{text}</span>
      {verdict && <Verdict verdict={verdict} />}
    </span>
  )
}
