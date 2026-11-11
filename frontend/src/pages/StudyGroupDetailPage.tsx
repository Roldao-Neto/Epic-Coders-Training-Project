import { queryKeys } from '@/api/queryKeys'
import {
  disbandStudyGroup,
  getStudyGroup,
  joinStudyGroup,
  leaveStudyGroup,
  renameStudyGroup,
  transferStudyGroupManager,
} from '@/api/studyGroups'
import type { StudyGroup } from '@/api/types'
import {
  CommunityActions,
  CommunityDetailLoader,
  CommunityHeader,
  CommunityMembers,
  type CommunityActionsConfig,
} from '@/components/CommunityDetail'
import { profilePathFor } from '@/components/paths'
import { ptBR } from '@/i18n/pt-BR'

const labels = ptBR.groups
const groupsPath = '/grupos'

const groupActionsConfig: CommunityActionsConfig<StudyGroup> = {
  kind: 'group',
  listPath: groupsPath,
  listKey: queryKeys.studyGroups,
  detailKey: queryKeys.studyGroup,
  rename: renameStudyGroup,
  transfer: transferStudyGroupManager,
  disband: disbandStudyGroup,
  join: joinStudyGroup,
  leave: leaveStudyGroup,
}

export function StudyGroupDetailPage() {
  return (
    <CommunityDetailLoader
      queryKey={queryKeys.studyGroup}
      fetchCommunity={getStudyGroup}
      fallbackTitle={labels.title}
      listPath={groupsPath}
    >
      {(group, session) => {
        const memberCount = ptBR.members.count(group.members.length)
        return (
          <>
            <CommunityHeader
              listLabel={labels.title}
              listPath={groupsPath}
              name={group.name}
              lead={
                <>
                  {memberCount}
                  {group.managerId === session.id && labels.managedByYou}
                </>
              }
              actions={<CommunityActions community={group} session={session} config={groupActionsConfig} canJoin />}
            />
            <CommunityMembers
              community={group}
              countLabel={memberCount}
              linkTo={(member) => profilePathFor(session, member.id)}
            />
          </>
        )
      }}
    </CommunityDetailLoader>
  )
}
