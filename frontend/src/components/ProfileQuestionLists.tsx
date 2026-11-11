import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { listQuestions } from '@/api/questions'
import { queryKeys } from '@/api/queryKeys'
import type { UserProfile } from '@/api/types'
import { gap } from '@/components/gap'
import { questionPath } from '@/components/paths'
import { profileQuestionRows, type SolvedRow, type TriedRow } from '@/components/profileQuestions'
import { Tabs } from '@/components/Tabs'
import { Verdict } from '@/components/Verdict'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.profile

type ProfileQuestionListsProps = { profile: Pick<UserProfile, 'solved' | 'tried'> }

export function ProfileQuestionLists({ profile }: ProfileQuestionListsProps) {
  const questionsQuery = useQuery({ queryKey: queryKeys.questions, queryFn: listQuestions })
  const { solved, tried } = profileQuestionRows(profile, questionsQuery.data)
  const solvedList = <SolvedList rows={solved} />
  const triedList = <TriedList rows={tried} />

  return (
    <>
      <div className="ec-stack ec-hide-m" style={gap(24)}>
        <section className="ec-stack" style={gap(12)}>
          <h2 className="ec-h2">{labels.solvedTitle}</h2>
          {solvedList}
        </section>
        <section className="ec-stack" style={gap(12)}>
          <h2 className="ec-h2">{labels.triedTitle}</h2>
          {triedList}
        </section>
      </div>
      <section className="ec-show-m">
        <Tabs
          label={labels.tabsLabel}
          items={[
            { value: 'solved', label: labels.solvedTab, count: solved.length, content: solvedList },
            { value: 'tried', label: labels.triedTab, count: tried.length, content: triedList },
          ]}
        />
      </section>
    </>
  )
}

function SolvedList({ rows }: { rows: SolvedRow[] }) {
  if (rows.length === 0) return <p className="ec-subtle">{labels.noSolved}</p>
  return (
    <ul className="ec-list">
      {rows.map((row) => (
        <QuestionRow key={row.id} row={row}>
          <Verdict verdict="Accepted" />
        </QuestionRow>
      ))}
    </ul>
  )
}

function TriedList({ rows }: { rows: TriedRow[] }) {
  if (rows.length === 0) return <p className="ec-subtle">{labels.noTried}</p>
  return (
    <ul className="ec-list">
      {rows.map((row) => (
        <QuestionRow key={row.id} row={row}>
          {row.lastVerdict === null ? (
            <span className="ec-cap ec-subtle">{labels.tried}</span>
          ) : (
            <Verdict verdict={row.lastVerdict} />
          )}
        </QuestionRow>
      ))}
    </ul>
  )
}

type QuestionRowProps = { row: SolvedRow; children: ReactNode }

function QuestionRow({ row, children }: QuestionRowProps) {
  return (
    <li>
      <Link className="ec-li" to={questionPath(row.id)}>
        <span className="ec-li__body">
          <span className="ec-li__title app-option-title">{row.title}</span>
          {row.origin && <span className="ec-li__meta">{row.origin}</span>}
        </span>
        {children}
      </Link>
    </li>
  )
}
