export const householdKeys = {
  all: ['households'] as const,
  list: () => [...householdKeys.all, 'list'] as const,
  detail: (id: string) => [...householdKeys.all, 'detail', id] as const,
  members: (id: string) => [...householdKeys.all, 'detail', id, 'members'] as const,
  invitations: (id: string) => [...householdKeys.all, 'detail', id, 'invitations'] as const,
}
