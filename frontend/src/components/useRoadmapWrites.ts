import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { queryKeys } from '@/api/queryKeys'
import { createRoadmap, updateRoadmap } from '@/api/roadmaps'
import type { Roadmap, RoadmapInput } from '@/api/types'
import { roadmapPath } from '@/components/paths'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

export function useRoadmapCache() {
  const queryClient = useQueryClient()
  const refetchList = () => queryClient.invalidateQueries({ queryKey: queryKeys.roadmaps, exact: true })
  const refetchRoadmap = (id: number) => queryClient.invalidateQueries({ queryKey: queryKeys.roadmap(id), exact: true })

  const cacheRoadmap = (roadmap: Roadmap) => queryClient.setQueryData(queryKeys.roadmap(roadmap.id), roadmap)

  function storeRoadmap(roadmap: Roadmap) {
    cacheRoadmap(roadmap)
    void refetchList()
    if (roadmap.parentId !== null) void refetchRoadmap(roadmap.parentId)
  }

  return { cacheRoadmap, storeRoadmap, refetchList, refetchRoadmap }
}

export function useRoadmapWrites() {
  const { storeRoadmap } = useRoadmapCache()
  const navigate = useNavigate()
  const toast = useToast()

  const createMutation = useMutation({
    mutationFn: createRoadmap,
    onSuccess: (roadmap) => {
      storeRoadmap(roadmap)
      toast.success(ptBR.toasts.roadmapCreated, roadmap.title)
      void navigate(roadmapPath(roadmap.id))
    },
  })

  const editMutation = useMutation({
    mutationFn: ({ id, input }: { id: number; input: RoadmapInput }) => updateRoadmap(id, input),
    onSuccess: (roadmap) => {
      storeRoadmap(roadmap)
      toast.success(ptBR.toasts.roadmapUpdated, roadmap.title)
    },
  })

  return { createMutation, editMutation }
}
