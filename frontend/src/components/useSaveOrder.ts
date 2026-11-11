import { useMutation } from '@tanstack/react-query'
import { settleAll } from '@/components/settleAll'
import type { ReorderChange } from '@/components/useReorder'
import { useToast } from '@/components/useToast'
import { ptBR } from '@/i18n/pt-BR'

export function useSaveOrder<T>(saveChange: (change: ReorderChange<T>) => Promise<unknown>, refetch: () => Promise<unknown>) {
  const toast = useToast()
  return useMutation({
    mutationFn: (changes: ReorderChange<T>[]) => settleAll(changes.map(saveChange)),
    onSuccess: () => toast.success(ptBR.toasts.orderSaved),
    onError: (error) => toast.error(ptBR.toasts.orderFailed, error),
    onSettled: refetch,
  })
}
