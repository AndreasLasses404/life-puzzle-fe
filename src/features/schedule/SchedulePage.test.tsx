import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import type { ScheduleEventResponse } from '@/shared/api/types'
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

    describe('timeline', () => {
      const withEvent = (id: string, extra: Partial<ScheduleEventResponse>) => ({
        ...scheduleEvents.dentist,
        id,
        ...extra,
      })
      const columnIds = () =>
        Array.from(document.querySelectorAll('[data-column]')).map((c) =>
          c.getAttribute('data-column'),
        )
      const percent = (value: string) => Number.parseFloat(value)

      it('no longer renders the card list for the day', async () => {
        mockScheduleData(allEvents)
        await openSchedule('?vy=dag')
        await screen.findByRole('button', { name: /Tandläkare/ })
        expect(screen.queryByText('Upprepas')).not.toBeInTheDocument()
        expect(screen.queryByRole('list')).not.toBeInTheDocument()
      })

      describe('day strip', () => {
        const strip = () => screen.getByRole('group', { name: 'Dag' })

        it('shows Monday to Sunday of the week with weekday and date, the selected day pressed', async () => {
          mockScheduleData()
          await openSchedule('?datum=2026-12-10&vy=dag')
          const buttons = within(strip()).getAllByRole('button')
          expect(buttons.map((b) => b.textContent)).toEqual([
            'Mån 7',
            'Tis 8',
            'Ons 9',
            'Tors 10',
            'Fre 11',
            'Lör 12',
            'Sön 13',
          ])
          expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual([
            'false',
            'false',
            'false',
            'true',
            'false',
            'false',
            'false',
          ])
          expect(buttons[3]).toHaveClass('bg-primary')
          expect(buttons[2]).not.toHaveClass('bg-primary')
        })

        it('puts a dot on today only', async () => {
          mockScheduleData()
          await openSchedule('?datum=2026-12-10&vy=dag')
          const withDot = within(strip())
            .getAllByRole('button')
            .filter((b) => b.querySelector('[data-today-dot]'))
          expect(withDot.map((b) => b.textContent)).toEqual(['Ons 9'])
          await userEvent.click(within(strip()).getByRole('button', { name: /^Fre/ }))
          expect(strip().querySelectorAll('[data-today-dot]')).toHaveLength(1)
        })

        it('has no dot in a week without today', async () => {
          mockScheduleData()
          await openSchedule('?datum=2026-12-15&vy=dag')
          expect(strip().querySelectorAll('[data-today-dot]')).toHaveLength(0)
        })

        it('changes the day without a new request for a day in the same week', async () => {
          const { listRequests } = mockScheduleData(allEvents)
          await openSchedule('?datum=2026-12-09&vy=dag')
          await screen.findByRole('button', { name: /Tandläkare/ })
          await userEvent.click(within(strip()).getByRole('button', { name: /^Mån/ }))
          expect(
            await screen.findByText('måndag 7 december', { selector: 'p' }),
          ).toBeInTheDocument()
          expect(within(strip()).getByRole('button', { name: /^Mån/ })).toHaveAttribute(
            'aria-pressed',
            'true',
          )
          expect(screen.getByRole('button', { name: 'Dag', pressed: true })).toBeInTheDocument()
          expect(screen.queryByRole('button', { name: /Tandläkare/ })).not.toBeInTheDocument()
          expect(listRequests).toHaveLength(1)
        })

        it('moves to the adjacent week when stepping across Monday and Sunday', async () => {
          mockScheduleData()
          await openSchedule('?datum=2026-12-07&vy=dag')
          await userEvent.click(screen.getByRole('button', { name: 'Föregående dag' }))
          expect(
            await screen.findByText('söndag 6 december', { selector: 'p' }),
          ).toBeInTheDocument()
          expect(
            within(strip())
              .getAllByRole('button')
              .map((b) => b.textContent),
          ).toEqual(['Mån 30', 'Tis 1', 'Ons 2', 'Tors 3', 'Fre 4', 'Lör 5', 'Sön 6'])
          expect(within(strip()).getByRole('button', { name: /^Sön/ })).toHaveAttribute(
            'aria-pressed',
            'true',
          )
          await userEvent.click(screen.getByRole('button', { name: 'Nästa dag' }))
          expect(
            await screen.findByText('måndag 7 december', { selector: 'p' }),
          ).toBeInTheDocument()
          await userEvent.click(screen.getByRole('button', { name: 'Idag' }))
          expect(
            await screen.findByText('onsdag 9 december', { selector: 'p' }),
          ).toBeInTheDocument()
          expect(within(strip()).getByRole('button', { name: /^Ons/ })).toHaveAttribute(
            'aria-pressed',
            'true',
          )
        })
      })

      describe('axis', () => {
        it('has hour labels 07:00 to 21:00 for a day within 07:00–22:00', async () => {
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await screen.findByRole('button', { name: /Tandläkare/ })
          for (let hour = 7; hour <= 21; hour++) {
            expect(screen.getByText(`${String(hour).padStart(2, '0')}:00`)).toBeInTheDocument()
          }
          expect(screen.queryByText('06:00')).not.toBeInTheDocument()
          expect(screen.queryByText('22:00')).not.toBeInTheDocument()
        })

        it('extends to include an early start and a late end', async () => {
          mockScheduleData([
            withEvent('e1', {
              title: 'Tidigt',
              start: '2026-12-09T05:30:00',
              end: '2026-12-09T06:30:00',
            }),
            withEvent('e2', {
              title: 'Sent',
              start: '2026-12-09T21:00:00',
              end: '2026-12-09T22:30:00',
            }),
          ])
          await openSchedule('?vy=dag')
          await screen.findByRole('button', { name: /Tidigt/ })
          expect(screen.getByText('05:00')).toBeInTheDocument()
          expect(screen.getByText('22:00')).toBeInTheDocument()
          expect(screen.queryByText('04:00')).not.toBeInTheDocument()
          expect(screen.queryByText('23:00')).not.toBeInTheDocument()
        })

        it('shows an empty axis and "Inget inplanerat" for a day without plans', async () => {
          mockScheduleData(allEvents)
          await openSchedule('?datum=2026-12-08&vy=dag')
          expect(await screen.findByText('Inget inplanerat')).toBeInTheDocument()
          expect(screen.getByText('07:00')).toBeInTheDocument()
          expect(screen.getByText('21:00')).toBeInTheDocument()
        })
      })

      describe('columns', () => {
        it('has one column per member in member order, sharing the width', async () => {
          useThreeMembers()
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await screen.findByRole('button', { name: /Tandläkare/ })
          expect(columnIds()).toEqual([ids.erik, ids.anna, ids.mio])
          const names = Array.from(document.querySelectorAll('[data-column]')).map(
            (c) => c.textContent,
          )
          expect(names).toEqual(['Erik', 'Anna', 'Mio'])
          for (const [i, name] of ['Erik', 'Anna', 'Mio'].entries()) {
            const group = screen.getByRole('group', { name })
            expect(percent(group.style.width)).toBeCloseTo(100 / 3)
            expect(percent(group.style.left)).toBeCloseTo((i * 100) / 3)
          }
        })

        it('shows only the selected members’ columns, and every column again for Alla', async () => {
          useThreeMembers()
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await screen.findByRole('button', { name: /Tandläkare/ })
          await userEvent.click(screen.getByRole('button', { name: 'Anna' }))
          expect(columnIds()).toEqual([ids.anna])
          expect(screen.getByRole('group', { name: 'Anna' }).style.width).toBe('100%')
          expect(screen.queryByRole('button', { name: /Tandläkare/ })).not.toBeInTheDocument()
          expect(screen.getByRole('button', { name: /Lunch med Lisa/ })).toBeInTheDocument()
          await userEvent.click(screen.getByRole('button', { name: 'Erik' }))
          expect(columnIds()).toEqual([ids.erik, ids.anna])
          await userEvent.click(screen.getByRole('button', { name: 'Alla' }))
          expect(columnIds()).toEqual([ids.erik, ids.anna, ids.mio])
        })
      })

      describe('blocks', () => {
        it('puts a member’s block in their column, by time, with title and time range', async () => {
          useThreeMembers()
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          const eriks = await screen.findByRole('group', { name: 'Erik' })
          const dentist = within(eriks).getByRole('button', { name: /Tandläkare/ })
          expect(within(dentist).getByText('09:00–10:00')).toBeInTheDocument()
          // 09:00 is 2 of the 15 hours from 07:00; the block lasts one hour.
          expect(percent(dentist.style.top)).toBeCloseTo((2 / 15) * 100)
          expect(percent(dentist.style.height)).toBeCloseTo((1 / 15) * 100)
          expect(dentist).toHaveClass('bg-member-1/15', 'text-member-1-ink')
          const annas = screen.getByRole('group', { name: 'Anna' })
          expect(within(annas).queryByRole('button', { name: /Tandläkare/ })).toBeNull()
          expect(within(annas).getByRole('button', { name: /Lunch med Lisa/ })).toHaveClass(
            'bg-member-2/15',
          )
        })

        it('cuts an event that runs past midnight at the edge of the day', async () => {
          mockScheduleData([
            withEvent('e1', {
              title: 'Nattvak',
              start: '2026-12-08T22:00:00',
              end: '2026-12-09T02:00:00',
            }),
          ])
          await openSchedule('?vy=dag')
          const block = await screen.findByRole('button', { name: /Nattvak/ })
          // The axis now spans 00:00–22:00; the block covers the first two hours.
          expect(percent(block.style.top)).toBeCloseTo(0)
          expect(percent(block.style.height)).toBeCloseTo((2 / 22) * 100)
        })

        it('lays out overlapping blocks of the same member side by side', async () => {
          mockScheduleData([
            withEvent('e1', {
              title: 'Möte',
              start: '2026-12-09T09:00:00',
              end: '2026-12-09T11:00:00',
            }),
            withEvent('e2', {
              title: 'Samtal',
              start: '2026-12-09T10:00:00',
              end: '2026-12-09T12:00:00',
            }),
          ])
          await openSchedule('?vy=dag')
          const first = await screen.findByRole('button', { name: /Möte/ })
          const second = screen.getByRole('button', { name: /Samtal/ })
          expect([first.style.left, first.style.width]).toEqual(['0%', '50%'])
          expect([second.style.left, second.style.width]).toEqual(['50%', '50%'])
        })

        it('draws a household event across all columns, whatever the chips say', async () => {
          useThreeMembers()
          mockScheduleData([
            withEvent('e1', {
              title: 'Familjemiddag',
              memberId: null,
              start: '2026-12-09T18:00:00',
              end: '2026-12-09T20:00:00',
            }),
          ])
          await openSchedule('?vy=dag')
          const dinner = await screen.findByRole('button', { name: /Familjemiddag/ })
          expect(within(dinner).getByText('Hela hushållet')).toBeInTheDocument()
          expect(within(dinner).getByText('18:00–20:00')).toBeInTheDocument()
          expect([dinner.style.left, dinner.style.width]).toEqual(['0%', '100%'])
          expect(dinner).toHaveClass('bg-primary')
          expect(screen.getByRole('group', { name: 'Erik' })).not.toContainElement(dinner)

          await userEvent.click(screen.getByRole('button', { name: 'Anna' }))
          expect(screen.getByRole('button', { name: /Familjemiddag/ })).toBeInTheDocument()
          expect(columnIds()).toEqual([ids.anna])
        })

        it('treats an event of a member that is not in the household as a household event', async () => {
          mockScheduleData([
            withEvent('e1', {
              title: 'Främling',
              memberId: '99999999-9999-4999-8999-999999999999',
            }),
          ])
          await openSchedule('?vy=dag')
          const block = await screen.findByRole('button', { name: /Främling/ })
          expect(within(block).getByText('Hela hushållet')).toBeInTheDocument()
          expect(block.style.width).toBe('100%')
        })

        it('shows all-day events in a row labelled Heldag, in the member’s column or across all', async () => {
          useThreeMembers()
          mockScheduleData([
            scheduleEvents.birthday,
            withEvent('e1', {
              title: 'Resa',
              start: '2026-12-09T00:00:00',
              end: '2026-12-10T00:00:00',
              isAllDay: true,
            }),
          ])
          await openSchedule('?vy=dag')
          expect(await screen.findByText('Heldag')).toBeInTheDocument()
          const birthday = screen.getByRole('button', { name: /Mormors födelsedag/ })
          expect(within(birthday).getByText('Hela hushållet')).toBeInTheDocument()
          expect(screen.getByRole('button', { name: 'Resa' })).toBeInTheDocument()
          // The all-day row is not on the hour axis.
          expect(screen.getByRole('group', { name: 'Erik' })).not.toContainElement(
            screen.getByRole('button', { name: 'Resa' }),
          )
        })

        it('opens the event sheet in edit mode from a block', async () => {
          useThreeMembers()
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await userEvent.click(await screen.findByRole('button', { name: /Tandläkare/ }))
          const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
          await waitFor(() =>
            expect(within(sheet).getByLabelText('Titel')).toHaveValue('Tandläkare'),
          )
        })

        it('opens the event sheet from an all-day block', async () => {
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await userEvent.click(await screen.findByRole('button', { name: /Mormors födelsedag/ }))
          const sheet = await screen.findByRole('dialog', { name: 'Ändra händelse' })
          await waitFor(() =>
            expect(within(sheet).getByLabelText('Titel')).toHaveValue('Mormors födelsedag'),
          )
        })
      })

      describe('now-line', () => {
        it('is drawn on today at the current time', async () => {
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          const line = await screen.findByLabelText('Nu')
          // 10:00 is 3 of the 15 hours from 07:00.
          expect(percent(line.style.top)).toBeCloseTo((3 / 15) * 100)
        })

        it('is absent on another day', async () => {
          mockScheduleData(allEvents)
          await openSchedule('?datum=2026-12-10&vy=dag')
          await screen.findByText('Inget inplanerat')
          expect(screen.queryByLabelText('Nu')).not.toBeInTheDocument()
        })

        it('is absent when the time is outside the axis', async () => {
          vi.setSystemTime(new Date('2026-12-09T23:00:00'))
          mockScheduleData(allEvents)
          await openSchedule('?vy=dag')
          await screen.findByRole('button', { name: /Tandläkare/ })
          expect(screen.queryByLabelText('Nu')).not.toBeInTheDocument()
        })
      })
    })
  })

  describe('month view', () => {
    const cell = (name: RegExp | string) => screen.findByRole('button', { name })
    const dots = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('[data-dot]')).map((d) => d.getAttribute('data-dot'))

    it('has three view buttons in the order Vecka, Dag, Månad, and Månad switches the view', async () => {
      mockScheduleData()
      await openSchedule()
      const group = screen.getByRole('group', { name: 'Vy' })
      expect(
        within(group)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Vecka', 'Dag', 'Månad'])
      await userEvent.click(within(group).getByRole('button', { name: 'Månad' }))
      expect(
        await within(group).findByRole('button', { name: 'Månad', pressed: true }),
      ).toBeInTheDocument()
      expect(screen.getByText('december 2026')).toBeInTheDocument()
      expect(await cell('onsdag 9 december, inga planer')).toBeInTheDocument()
    })

    it('shows the weekday header, 5 weeks for December 2026 and the legend', async () => {
      mockScheduleData()
      await openSchedule('?vy=manad')
      await cell(/onsdag 9 december/)
      for (const label of ['Mån', 'Tis', 'Ons', 'Tors', 'Fre', 'Lör', 'Sön']) {
        expect(screen.getByText(label)).toBeInTheDocument()
      }
      const cells = document.querySelectorAll('button[data-date]')
      expect(cells).toHaveLength(35)
      expect(cells[0].getAttribute('data-date')).toBe('2026-11-30')
      expect(cells[34].getAttribute('data-date')).toBe('2027-01-03')
      expect(
        screen.getByText(
          'Prickarna visar vem som har planer · stapeln betyder en plan för alla · tryck på en dag för att öppna den',
        ),
      ).toBeInTheDocument()
    })

    it('requests the whole grid, first to last day, in one query', async () => {
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule('?vy=manad')
      await cell(/onsdag 9 december, 4 planer/)
      expect(listRequests).toHaveLength(1)
      expect(listRequests[0].searchParams.get('from')).toBe('2026-11-30')
      expect(listRequests[0].searchParams.get('to')).toBe('2027-01-03')
    })

    it('shows a dot per member with plans, in member order, and a bar for household-wide plans', async () => {
      useThreeMembers()
      mockScheduleData(allEvents)
      await openSchedule('?vy=manad')
      const wednesday = await cell('onsdag 9 december, 4 planer')
      expect(dots(wednesday)).toEqual([ids.erik, ids.anna, ids.mio])
      const [erik, anna, mio] = Array.from(wednesday.querySelectorAll('[data-dot]'))
      expect(erik).toHaveClass('bg-member-1')
      expect(anna).toHaveClass('bg-member-2')
      expect(mio).toHaveClass('bg-member-3')
      expect(wednesday.querySelector('[data-bar]')).not.toBeNull()

      const monday = await cell('måndag 7 december, 1 plan')
      expect(dots(monday)).toEqual([ids.mio])
      expect(monday.querySelector('[data-bar]')).toBeNull()

      const tuesday = await cell('tisdag 8 december, inga planer')
      expect(dots(tuesday)).toEqual([])
      expect(tuesday.querySelector('[data-bar]')).toBeNull()
      // The all-day event ends at midnight and does not spill onto Thursday.
      expect(await cell('torsdag 10 december, inga planer')).toBeInTheDocument()
    })

    it('shows no dot for a member that is not in the household', async () => {
      useThreeMembers()
      mockScheduleData([
        { ...scheduleEvents.dentist, memberId: '99999999-9999-4999-8999-999999999999' },
      ])
      await openSchedule('?vy=manad')
      const wednesday = await cell('onsdag 9 december, 1 plan')
      expect(dots(wednesday)).toEqual([])
      expect(wednesday.querySelector('[data-bar]')).toBeNull()
    })

    it('applies the member filter to dots, counts and bar without a new request', async () => {
      useThreeMembers()
      const { listRequests } = mockScheduleData(allEvents)
      await openSchedule('?vy=manad')
      await cell('onsdag 9 december, 4 planer')
      await userEvent.click(screen.getByRole('button', { name: 'Erik' }))
      const wednesday = await cell('onsdag 9 december, 2 planer')
      expect(dots(wednesday)).toEqual([ids.erik])
      expect(wednesday.querySelector('[data-bar]')).not.toBeNull()
      expect(await cell('måndag 7 december, inga planer')).toBeInTheDocument()
      expect(listRequests).toHaveLength(1)
    })

    it('marks today, the selected day and days outside the month', async () => {
      mockScheduleData()
      await openSchedule('?datum=2026-12-15&vy=manad')
      const todayCell = await cell(/onsdag 9 december/)
      expect(todayCell.firstElementChild).toHaveClass('bg-primary')
      expect(todayCell).not.toHaveClass('bg-accent')
      expect(await cell(/tisdag 15 december/)).toHaveClass('bg-accent')
      expect(await cell(/måndag 30 november/)).toHaveClass('text-muted-foreground')
      expect(await cell(/söndag 3 januari/)).toHaveClass('text-muted-foreground')
      expect(todayCell).not.toHaveClass('text-muted-foreground')
    })

    it('opens a tapped day in the day view', async () => {
      mockScheduleData(allEvents)
      await openSchedule('?vy=manad')
      await userEvent.click(await cell('onsdag 9 december, 4 planer'))
      expect(await screen.findByText('onsdag 9 december', { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Dag', pressed: true })).toBeInTheDocument()
      expect(await screen.findByText('Tandläkare')).toBeInTheDocument()
    })

    it('also opens a day outside the month', async () => {
      mockScheduleData()
      await openSchedule('?vy=manad')
      await userEvent.click(await cell(/söndag 3 januari/))
      expect(await screen.findByText('söndag 3 januari', { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Dag', pressed: true })).toBeInTheDocument()
    })

    it('steps a calendar month at a time, clamps the day, and Idag keeps the month view', async () => {
      const { listRequests } = mockScheduleData()
      await openSchedule('?datum=2027-01-31&vy=manad')
      expect(await screen.findByText('januari 2027')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Nästa månad' }))
      expect(await screen.findByText('februari 2027')).toBeInTheDocument()
      expect(await cell('söndag 28 februari, inga planer')).toHaveClass('bg-accent')
      await waitFor(() => expect(listRequests).toHaveLength(2))
      expect(listRequests[1].searchParams.get('from')).toBe('2027-02-01')
      expect(listRequests[1].searchParams.get('to')).toBe('2027-02-28')

      await userEvent.click(screen.getByRole('button', { name: 'Föregående månad' }))
      expect(await screen.findByText('januari 2027')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Idag' }))
      expect(await screen.findByText('december 2026')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Månad', pressed: true })).toBeInTheDocument()
    })

    it('shows the skeleton while loading', async () => {
      server.use(
        http.get(eventsUrl, async () => {
          await new Promise((resolve) => setTimeout(resolve, 100))
          return HttpResponse.json(page([]))
        }),
      )
      await openSchedule('?vy=manad')
      expect(screen.getByLabelText('Laddar schema')).toBeInTheDocument()
      expect(await cell(/onsdag 9 december/)).toBeInTheDocument()
      expect(screen.queryByLabelText('Laddar schema')).not.toBeInTheDocument()
    })

    it('shows ErrorRetry when the request fails, and retries', async () => {
      server.use(http.get(eventsUrl, () => HttpResponse.json({ status: 500 }, { status: 500 })))
      await openSchedule('?vy=manad')
      const retry = await screen.findByRole('button', { name: 'Försök igen' })
      mockScheduleData([scheduleEvents.dentist])
      await userEvent.click(retry)
      expect(await cell('onsdag 9 december, 1 plan')).toBeInTheDocument()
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
