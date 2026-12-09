import type { components } from './schema'

type Schemas = components['schemas']

export type HouseholdResponse = Schemas['HouseholdResponse']
export type MemberResponse = Schemas['MemberResponse']
export type MonthResponse = Schemas['MonthResponse']
export type MonthDetailResponse = Schemas['MonthDetailResponse']
export type MonthEntryResponse = Schemas['MonthEntryResponse']
export type SettlementResponse = Schemas['SettlementResponse']
export type InvitationResponse = Schemas['InvitationResponse']
export type MyInvitationResponse = Schemas['MyInvitationResponse']
export type TransferResponse = Schemas['TransferResponse']
export type GroceryListResponse = Schemas['GroceryListResponse']
export type GroceryListDetailResponse = Schemas['GroceryListDetailResponse']
export type GroceryItemResponse = Schemas['GroceryItemResponse']
export type ScheduleOccurrenceResponse = Schemas['ScheduleOccurrenceResponse']
export type ScheduleOccurrenceResponsePagedResponse =
  Schemas['ScheduleOccurrenceResponsePagedResponse']
export type ScheduleEventResponse = Schemas['ScheduleEventResponse']
export type CreateScheduleEventRequest = Schemas['CreateScheduleEventRequest']
export type UpdateScheduleEventRequest = Schemas['UpdateScheduleEventRequest']
