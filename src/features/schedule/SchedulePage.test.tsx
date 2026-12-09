import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { paths } from '@/shared/routes/paths'
import {
  API_BASE_URL,
  childMember,
  household,
  ids,
  ownerMember,
  partnerMember,
  scheduleEvents,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { mockScheduleData } from '@/test/msw/scheduleHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const eventsUrl = `${API_BASE_URL}/api/households/${household.id}/schedule-events`
const allEvents = Object.values(scheduleEvents)

function useThreeMembers() {
  server.use(
    http.get(`${API_BASE_URL}/api/households/${household.id}/members`, () =>
      HttpResponse.json(page([ownerMember, partnerMember, childMember])),
    ),
  )
}

/** Opens the schedule; `search` is the part after `schema`, e.g. `?vy=dag`. */
async function openSchedule(search = '') {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `${paths.schedule(household.id)}${search}`,
  })
  await screen.findByRole('heading', { level: 1, name: 'Schema' })
}

const day = (name: RegExp) => screen.findByRole('region', { name })

describe('SchedulePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // Wednesday; the week is 7–13 December.
    vi.setSystemTime(new Date('2026-12-09T10:00:00'))
    mockHouseholdData()
  })
  afterEach(() => vi.useRealTimers())

  describe('week view', () => {
    it('lists the 7 days Monday to Sunday', async () => {
      mockScheduleData()
      await openSchedule()
      const headings = (await screen.findAllByRole('heading', { level: 2 })).map(
        (h) => h.textContent,
      )
      expect(headings).toEqual([
        'måndag 7 december',
        'tisdag 8 december',
        'onsdag 9 december · idag',
        'torsdag 10 december',
        'fredag 11 december',
        'lördag 12 december',
        'söndag 13 december',
      ])
      expect(screen.getByRole('button', { name: 'Vecka', pressed: true })).toBeInTheDocument()
    })

    it('shows title, time range, member and a repeat indicator per occurrence', async () => {
      useThreeMembers()
      mockScheduleData(allEvents)
      await openSchedule()
      const wednesday = await day(/onsdag 9 december/)
      const dentist = await within(wednesday).findByRole('button', { name: /Tandläkare/ })
      expect(within(dentist).getByText('09:00–10:00')).toBeInTheDocument()
      expect(within(dentist).getByText('Erik')).toBeInTheDocument()
      expect(within(dentist).queryByText('Upprepas')).not.toBeInTheDocument()

      const football = within(wednesday).getByRole('button', { name: /Fotboll/ })
      expect(within(football).getByText('17:00–18:30')).toBeInTheDocument()
      expect(within(football).getByText('Mio')).toBeInTheDocument()
      expect(within(football).getByText('Upprepas')).toBeInTheDocument()
    })

    it('says Heldag and Hela hushållet, with all-day occurrences first', async () => {
      mockScheduleData(allEvents)
      await openSchedule()
      const wednesday = await day(/onsdag 9 december/)
      await within(wednesday).findByText('Tandläkare')
      const titles = within(wednesday)
        .getAllByRole('button')
        .map((b) => b.querySelector('span > span')?.textContent)
      expect(titles).toEqual(['Mormors födelsedag', 'Tandläkare', 'Lunch med Lisa', 'Fotboll'])
      const birthday = within(wednesday).getByRole('button', { name: /Mormors födelsedag/ })
      expect(within(birthday).getByText('Heldag')).toBeInTheDocument()
      expect(within(birthday).getByText('Hela hushållet')).toBeInTheDocument()
    })

    it('shows a recurring event on each of its weekdays and an empty state elsewhere', async () => {
      mockScheduleData([scheduleEvents.football])
      await openSchedule()
      await within(await day(/måndag 7 december/)).findByText('Fotboll')
      expect(within(await day(/onsdag 9 december/)).getByText('Fotboll')).toBeInTheDocument()
      expect(
        within(await day(/tisdag 8 december/)).getByText('Inget inplanerat'),
      ).toBeInTheDocument()
      expect(screen.getAllByText('Inget inplanerat')).toHaveLength(5)
    })

    it('requests the visible week, Monday to Sunday, in one query', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule()
      await screen.findByText('Tandläkare')
      expect(listRequests).toHaveLength(1)
      expect(listRequests[0].searchParams.get('from')).toBe('2026-12-07')
      expect(listRequests[0].searchParams.get('to')).toBe('2026-12-13')
    })
  })

  describe('day view', () => {
    it('shows the occurrences of the one day from ?datum and ?vy=dag', async () => {
      mockScheduleData(allEvents)
      await openSchedule('?datum=2026-12-07&vy=dag')
      expect(await screen.findByText('Fotboll')).toBeInTheDocument()
      expect(screen.queryByText('Tandläkare')).not.toBeInTheDocument()
      expect(screen.getByText('måndag 7 december', { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Dag', pressed: true })).toBeInTheDocument()
    })

    it('shows an empty state for a day without occurrences', async () => {
      mockScheduleData(allEvents)
      await openSchedule('?datum=2026-12-08&vy=dag')
      expect(await screen.findByText('Inget inplanerat')).toBeInTheDocument()
    })

    it('reuses the query of the containing week when switching view or day', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule()
      await screen.findByText('Tandläkare')
      await userEvent.click(screen.getByRole('button', { name: 'Dag' }))
      expect(await screen.findByText('onsdag 9 december', { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByText('Tandläkare')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Nästa dag' }))
      expect(await screen.findByText('torsdag 10 december', { selector: 'p' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Föregående dag' }))
      await userEvent.click(screen.getByRole('button', { name: 'Föregående dag' }))
      await userEvent.click(screen.getByRole('button', { name: 'Föregående dag' }))
      expect(await screen.findByText('måndag 7 december', { selector: 'p' })).toBeInTheDocument()
      expect(listRequests).toHaveLength(1)
      await userEvent.click(screen.getByRole('button', { name: 'Föregående dag' }))
      await waitFor(() => expect(listRequests).toHaveLength(2))
      expect(listRequests[1].searchParams.get('from')).toBe('2026-11-30')
      expect(listRequests[1].searchParams.get('to')).toBe('2026-12-06')
    })
  })

  describe('search params', () => {
    it('default to today and the week view', async () => {
      mockScheduleData()
      await openSchedule()
      expect(screen.getByText(/^7 dec\.? – 13 dec\.? 2026$/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Vecka', pressed: true })).toBeInTheDocument()
    })

    it.each(['?datum=nonsense&vy=month', '?datum=2026-02-30&vy=', '?datum=&vy=år'])(
      'fall back to the defaults for %s',
      async (search) => {
        mockScheduleData()
        await openSchedule(search)
        expect(screen.getByText(/^7 dec\.? – 13 dec\.? 2026$/)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Vecka', pressed: true })).toBeInTheDocument()
      },
    )

    it('keep a valid date with an invalid view', async () => {
      mockScheduleData()
      await openSchedule('?datum=2026-12-21&vy=månad')
      expect(screen.getByText(/^21 dec\.? – 27 dec\.? 2026$/)).toBeInTheDocument()
    })
  })

  describe('navigation', () => {
    it('moves a week at a time in the week view, and Idag returns to the current week', async () => {
      const { listRequests } = mockScheduleData()
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: 'Nästa vecka' }))
      expect(await screen.findByText(/^14 dec\.? – 20 dec\.? 2026$/)).toBeInTheDocument()
      await waitFor(() => expect(listRequests).toHaveLength(2))
      expect(listRequests[1].searchParams.get('from')).toBe('2026-12-14')

      await userEvent.click(screen.getByRole('button', { name: 'Föregående vecka' }))
      await userEvent.click(screen.getByRole('button', { name: 'Föregående vecka' }))
      expect(await screen.findByText(/^30 nov\.? – 6 dec\.? 2026$/)).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Idag' }))
      expect(await screen.findByText(/^7 dec\.? – 13 dec\.? 2026$/)).toBeInTheDocument()
    })

    it('moves a day at a time in the day view, and Idag returns to today', async () => {
      mockScheduleData()
      await openSchedule('?datum=2026-12-31&vy=dag')
      await userEvent.click(screen.getByRole('button', { name: 'Nästa dag' }))
      expect(await screen.findByText('fredag 1 januari', { selector: 'p' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Idag' }))
      expect(await screen.findByText('onsdag 9 december', { selector: 'p' })).toBeInTheDocument()
    })
  })

  describe('loading and errors', () => {
    it('shows a skeleton while loading', async () => {
      server.use(
        http.get(eventsUrl, async () => {
          await new Promise((resolve) => setTimeout(resolve, 100))
          return HttpResponse.json(page([]))
        }),
      )
      await openSchedule()
      expect(screen.getByLabelText('Laddar schema')).toBeInTheDocument()
      expect(await screen.findAllByText('Inget inplanerat')).toHaveLength(7)
      expect(screen.queryByLabelText('Laddar schema')).not.toBeInTheDocument()
    })

    it('shows ErrorRetry when the request fails, and retries', async () => {
      server.use(http.get(eventsUrl, () => HttpResponse.json({ status: 500 }, { status: 500 })))
      await openSchedule()
      const retry = await screen.findByRole('button', { name: 'Försök igen' })
      mockScheduleData([scheduleEvents.dentist])
      await userEvent.click(retry)
      expect(await screen.findByText('Tandläkare')).toBeInTheDocument()
    })
  })

  describe('member filter chips', () => {
    it('has Alla and one chip per member, with Alla selected at first', async () => {
      useThreeMembers()
      mockScheduleData(allEvents)
      await openSchedule()
      const chips = await screen.findByRole('group', { name: 'Filtrera på medlem' })
      expect(
        within(chips)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Alla', 'Erik', 'Anna', 'Mio'])
      expect(within(chips).getByRole('button', { name: 'Alla', pressed: true })).toBeInTheDocument()
    })

    it('shows household-wide occurrences and those of the selected members, without a new request', async () => {
      useThreeMembers()
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule()
      await screen.findByText('Tandläkare')
      const wednesday = await day(/onsdag 9 december/)
      expect(listRequests).toHaveLength(1)

      await userEvent.click(screen.getByRole('button', { name: 'Erik' }))
      expect(within(wednesday).getByText('Tandläkare')).toBeInTheDocument()
      expect(within(wednesday).getByText('Mormors födelsedag')).toBeInTheDocument()
      expect(within(wednesday).queryByText('Lunch med Lisa')).not.toBeInTheDocument()
      expect(within(wednesday).queryByText('Fotboll')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Alla', pressed: false })).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: /^Mio/ }))
      expect(within(wednesday).getByText('Fotboll')).toBeInTheDocument()
      expect(within(wednesday).getByText('Tandläkare')).toBeInTheDocument()
      expect(within(wednesday).queryByText('Lunch med Lisa')).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Erik' }))
      expect(within(wednesday).queryByText('Tandläkare')).not.toBeInTheDocument()
      expect(within(wednesday).getByText('Fotboll')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Alla' }))
      expect(within(wednesday).getByText('Tandläkare')).toBeInTheDocument()
      expect(within(wednesday).getByText('Lunch med Lisa')).toBeInTheDocument()
      expect(within(wednesday).getByText('Fotboll')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Mio/, pressed: false })).toBeInTheDocument()

      expect(listRequests).toHaveLength(1)
    })

    it('keeps the filter when moving to another week', async () => {
      useThreeMembers()
      mockScheduleData(allEvents)
      await openSchedule()
      await screen.findByText('Tandläkare')
      await userEvent.click(screen.getByRole('button', { name: 'Anna' }))
      await userEvent.click(screen.getByRole('button', { name: 'Nästa vecka' }))
      await screen.findByText(/^14 dec\.? – 20 dec\.? 2026$/)
      expect(screen.getByRole('button', { name: 'Anna', pressed: true })).toBeInTheDocument()
    })
  })

  describe('event sheet: create', () => {
    it('opens from "+ Ny händelse" with the start on the selected day', async () => {
      mockScheduleData()
      await openSchedule('?datum=2026-12-11')
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      expect(within(sheet).getByLabelText('Startdatum')).toHaveValue('2026-12-11')
      expect(within(sheet).getByLabelText('Slutdatum')).toHaveValue('2026-12-11')
      expect(within(sheet).getByLabelText('Titel')).toHaveValue('')
      expect(within(sheet).getByRole('combobox', { name: 'Vem' })).toHaveTextContent(
        'Hela hushållet',
      )
    })

    it('sends a timed event and shows it afterwards', async () => {
      useThreeMembers()
      const { bodies } = mockScheduleData()
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.type(within(sheet).getByLabelText('Titel'), '  Simskola ')
      await userEvent.click(within(sheet).getByRole('combobox', { name: 'Vem' }))
      await userEvent.click(await screen.findByRole('option', { name: 'Mio' }))
      fireEvent.change(within(sheet).getByLabelText('Startdatum'), {
        target: { value: '2026-12-10' },
      })
      fireEvent.change(within(sheet).getByLabelText('Starttid'), { target: { value: '16:15' } })
      fireEvent.change(within(sheet).getByLabelText('Sluttid'), { target: { value: '17:00' } })
      // Moving the start also moved the end date along.
      expect(within(sheet).getByLabelText('Slutdatum')).toHaveValue('2026-12-10')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))

      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0]).toEqual({
        method: 'POST',
        body: {
          title: 'Simskola',
          memberId: ids.mio,
          start: '2026-12-10T16:15:00',
          end: '2026-12-10T17:00:00',
          isAllDay: false,
          repeatDays: [],
          repeatUntil: null,
        },
      })
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ny händelse' })).not.toBeInTheDocument(),
      )
      expect(
        await within(await day(/torsdag 10 december/)).findByText('Simskola'),
      ).toBeInTheDocument()
    })

    it('sends an all-day event with 00:00 times and an exclusive end', async () => {
      const { bodies } = mockScheduleData()
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.type(within(sheet).getByLabelText('Titel'), 'Semester')
      await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Heldag' }))
      expect(within(sheet).queryByLabelText('Starttid')).not.toBeInTheDocument()
      expect(within(sheet).queryByLabelText('Sluttid')).not.toBeInTheDocument()
      fireEvent.change(within(sheet).getByLabelText('Till och med'), {
        target: { value: '2026-12-11' },
      })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0].body).toEqual({
        title: 'Semester',
        memberId: null,
        start: '2026-12-09T00:00:00',
        end: '2026-12-12T00:00:00',
        isAllDay: true,
        repeatDays: [],
        repeatUntil: null,
      })
    })

    it('sends a weekly repeating event with English weekday names', async () => {
      const { bodies } = mockScheduleData()
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.type(within(sheet).getByLabelText('Titel'), 'Gympa')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Fre' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ons' }))
      fireEvent.change(within(sheet).getByLabelText('Upprepa till'), {
        target: { value: '2027-03-31' },
      })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0].body).toMatchObject({
        title: 'Gympa',
        start: '2026-12-09T09:00:00',
        end: '2026-12-09T10:00:00',
        repeatDays: ['Wednesday', 'Friday'],
        repeatUntil: '2027-03-31',
      })
    })

    it('checks the rules before sending anything', async () => {
      const { bodies } = mockScheduleData()
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(await within(sheet).findByText('Ange en titel')).toBeInTheDocument()

      await userEvent.type(within(sheet).getByLabelText('Titel'), 'Möte')
      fireEvent.change(within(sheet).getByLabelText('Sluttid'), { target: { value: '08:00' } })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Fre' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(
        await within(sheet).findByText('Sluttiden måste vara efter starttiden'),
      ).toBeInTheDocument()
      expect(
        within(sheet).getByText('Upprepningen måste inkludera startdagen (onsdag)'),
      ).toBeInTheDocument()
      expect(bodies).toHaveLength(0)
    })

    it('puts a 400’s field errors under the matching fields and other errors in FormError', async () => {
      mockScheduleData()
      server.use(
        http.post(eventsUrl, () =>
          HttpResponse.json(
            {
              status: 400,
              errors: {
                TITLE: ['Titeln är upptagen.'],
                Start: ['Starten ligger för långt bort.'],
                repeatDays: ['Fel veckodag.'],
                something: ['Okänt fel.'],
              },
            },
            { status: 400 },
          ),
        ),
      )
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.type(within(sheet).getByLabelText('Titel'), 'Möte')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(await within(sheet).findByText('Titeln är upptagen.')).toBeInTheDocument()
      expect(within(sheet).getByText('Starten ligger för långt bort.')).toBeInTheDocument()
      expect(within(sheet).getByText('Fel veckodag.')).toBeInTheDocument()
      // A key that matches no field is reported in FormError.
      expect(within(sheet).getByText('Något gick fel. Försök igen.')).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Ny händelse' })).toBeInTheDocument()
    })

    it('shows other failures in FormError and keeps the sheet open', async () => {
      mockScheduleData()
      server.use(http.post(eventsUrl, () => HttpResponse.json({ status: 500 }, { status: 500 })))
      await openSchedule()
      await userEvent.click(screen.getByRole('button', { name: '+ Ny händelse' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny händelse' })
      await userEvent.type(within(sheet).getByLabelText('Titel'), 'Möte')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(await within(sheet).findByRole('alert')).toHaveTextContent('Något gick fel')
    })
  })

  describe('event sheet: edit and delete', () => {
    it('opens for the tapped occurrence, loaded by id', async () => {
      mockScheduleData(allEvents)
      const requested: string[] = []
      // Records the call, then falls through to the in-memory handler.
      server.use(
        http.get(`${eventsUrl}/:id`, ({ request }) => {
          requested.push(`GET ${new URL(request.url).pathname}`)
        }),
      )
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await waitFor(() => expect(within(sheet).getByLabelText('Titel')).toHaveValue('Tandläkare'))
      expect(requested).toContain(
        `GET /api/households/${household.id}/schedule-events/${scheduleEvents.dentist.id}`,
      )
      expect(within(sheet).getByLabelText('Startdatum')).toHaveValue('2026-12-09')
      expect(within(sheet).getByLabelText('Starttid')).toHaveValue('09:00')
      expect(within(sheet).getByLabelText('Sluttid')).toHaveValue('10:00')
      expect(within(sheet).getByRole('combobox', { name: 'Vem' })).toHaveTextContent('Erik')
      expect(within(sheet).queryByRole('note')).not.toBeInTheDocument()
    })

    it('shows the all-day end as the inclusive last day', async () => {
      mockScheduleData([
        {
          ...scheduleEvents.birthday,
          start: '2026-12-09T00:00:00',
          end: '2026-12-12T00:00:00',
        },
      ])
      await openSchedule()
      await userEvent.click(
        (await screen.findAllByRole('button', { name: /Mormors födelsedag/ }))[0],
      )
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await waitFor(() =>
        expect(within(sheet).getByLabelText('Titel')).toHaveValue('Mormors födelsedag'),
      )
      expect(within(sheet).getByRole('checkbox', { name: 'Heldag' })).toBeChecked()
      expect(within(sheet).getByLabelText('Till och med')).toHaveValue('2026-12-11')
    })

    it('saves changes with a PUT and refetches the schedule', async () => {
      const { bodies } = mockScheduleData(allEvents)
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      const title = within(sheet).getByLabelText('Titel')
      await waitFor(() => expect(title).toHaveValue('Tandläkare'))
      await userEvent.clear(title)
      await userEvent.type(title, 'Tandläkare Erik')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0]).toEqual({
        method: 'PUT',
        body: {
          title: 'Tandläkare Erik',
          memberId: ids.erik,
          start: '2026-12-09T09:00:00',
          end: '2026-12-09T10:00:00',
          isAllDay: false,
          repeatDays: [],
          repeatUntil: null,
        },
      })
      expect(await screen.findByText('Tandläkare Erik')).toBeInTheDocument()
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra händelse' })).not.toBeInTheDocument(),
      )
    })

    it('warns that changes and deletion apply to all repeats of a recurring event', async () => {
      mockScheduleData(allEvents)
      await openSchedule()
      await userEvent.click((await screen.findAllByRole('button', { name: /Fotboll/ }))[0])
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      expect(await within(sheet).findByRole('note')).toHaveTextContent(
        'Ändringar och borttagning gäller alla upprepningar',
      )
      expect(within(sheet).getByRole('button', { name: 'Mån', pressed: true })).toBeInTheDocument()
      expect(within(sheet).getByRole('button', { name: 'Ons', pressed: true })).toBeInTheDocument()
      expect(within(sheet).getByRole('button', { name: 'Tis', pressed: false })).toBeInTheDocument()
    })

    it('asks before deleting and says the whole series goes when the event repeats', async () => {
      const { events } = mockScheduleData(allEvents)
      await openSchedule()
      const wednesday = await day(/onsdag 9 december/)
      await userEvent.click(await within(wednesday).findByRole('button', { name: /Fotboll/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await within(sheet).findByRole('note')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort händelse' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(confirm).toHaveTextContent('Hela serien tas bort')

      await userEvent.click(within(confirm).getByRole('button', { name: 'Avbryt' }))
      expect(events).toHaveLength(4)

      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort händelse' }))
      await userEvent.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ta bort' }),
      )
      await waitFor(() => expect(events).toHaveLength(3))
      await waitFor(() => expect(screen.queryByText('Fotboll')).not.toBeInTheDocument())
      expect(screen.queryByRole('dialog', { name: 'Ändra händelse' })).not.toBeInTheDocument()
    })

    it('does not talk about a series when a one-off event is deleted', async () => {
      mockScheduleData(allEvents)
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await waitFor(() => expect(within(sheet).getByLabelText('Titel')).toHaveValue('Tandläkare'))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort händelse' }))
      const confirm = await screen.findByRole('alertdialog')
      expect(confirm).not.toHaveTextContent(/serie/i)
      await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))
      await waitFor(() => expect(screen.queryByText('Tandläkare')).not.toBeInTheDocument())
    })
  })

  describe('event sheet: 404', () => {
    it('on load: closes the sheet, refetches and toasts', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      server.use(
        http.get(`${eventsUrl}/:id`, () => HttpResponse.json({ status: 404 }, { status: 404 })),
      )
      await openSchedule()
      const button = await screen.findByRole('button', { name: /Tandläkare/ })
      const before = listRequests.length
      await userEvent.click(button)
      expect(await screen.findByText('Händelsen finns inte längre')).toBeInTheDocument()
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra händelse' })).not.toBeInTheDocument(),
      )
      await waitFor(() => expect(listRequests.length).toBeGreaterThan(before))
    })

    it('on update: closes, refetches and toasts', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await waitFor(() => expect(within(sheet).getByLabelText('Titel')).toHaveValue('Tandläkare'))
      server.use(
        http.put(`${eventsUrl}/:id`, () => HttpResponse.json({ status: 404 }, { status: 404 })),
      )
      const before = listRequests.length
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(await screen.findByText('Händelsen finns inte längre')).toBeInTheDocument()
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra händelse' })).not.toBeInTheDocument(),
      )
      await waitFor(() => expect(listRequests.length).toBeGreaterThan(before))
    })

    it('on delete: closes, refetches and toasts', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule()
      await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
      await waitFor(() => expect(within(sheet).getByLabelText('Titel')).toHaveValue('Tandläkare'))
      server.use(
        http.delete(`${eventsUrl}/:id`, () => HttpResponse.json({ status: 404 }, { status: 404 })),
      )
      const before = listRequests.length
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort händelse' }))
      await userEvent.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ta bort' }),
      )
      expect(await screen.findByText('Händelsen finns inte längre')).toBeInTheDocument()
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra händelse' })).not.toBeInTheDocument(),
      )
      await waitFor(() => expect(listRequests.length).toBeGreaterThan(before))
    })
  })
})
