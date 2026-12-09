import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '@/test/renderWithProviders'
import { BottomNav } from './BottomNav'

function Probe() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

const shell = (
  <>
    <Probe />
    <BottomNav householdId="h1" />
  </>
)

const routes = [
  { path: '/hushall/:householdId/*', element: shell },
  { path: '/hushall/:householdId', element: shell },
]

function renderNav(route = '/hushall/h1/ekonomi/manad/2026-12') {
  return renderWithProviders(null, { routes, route })
}

describe('BottomNav', () => {
  it('links Hem and Inställningar', () => {
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Huvudmeny' })
    expect(within(nav).getByRole('link', { name: 'Hem' })).toHaveAttribute('href', '/hushall/h1')
    expect(within(nav).getByRole('link', { name: 'Inställningar' })).toHaveAttribute(
      'href',
      '/hushall/h1/installningar',
    )
  })

  it('marks the current section under the centre button', () => {
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Huvudmeny' })
    expect(within(nav).getByRole('button', { name: 'Funktioner' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(within(nav).getByText('Ekonomi')).toBeInTheDocument()
  })

  it('opens the features sheet with live and coming sections', async () => {
    renderNav()
    await userEvent.click(screen.getByRole('button', { name: 'Funktioner' }))
    const sheet = await screen.findByRole('dialog', { name: 'Funktioner' })
    const economy = within(sheet).getByRole('link', { name: /Ekonomi/ })
    expect(economy).toHaveAttribute('aria-current', 'page')
    expect(within(economy).getByText('Öppen nu')).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /Inköpslista/ })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /Schema/ })).toHaveAttribute(
      'href',
      '/hushall/h1/schema',
    )
    expect(within(sheet).getByText('Skafferi')).toBeInTheDocument()
    expect(within(sheet).queryByRole('link', { name: /Skafferi/ })).toBeNull()
  })

  it('closes the sheet when a link is tapped, also the current one', async () => {
    renderNav()
    await userEvent.click(screen.getByRole('button', { name: 'Funktioner' }))
    let sheet = await screen.findByRole('dialog', { name: 'Funktioner' })
    await userEvent.click(within(sheet).getByRole('link', { name: /Ekonomi/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funktioner' })).toBeNull())

    await userEvent.click(screen.getByRole('button', { name: 'Funktioner' }))
    sheet = await screen.findByRole('dialog', { name: 'Funktioner' })
    await userEvent.click(within(sheet).getByRole('link', { name: /Inköpslista/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funktioner' })).toBeNull())
    expect(screen.getByTestId('location')).toHaveTextContent('/hushall/h1/inkopslistor')
  })
})
