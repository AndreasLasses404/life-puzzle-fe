import { useState, type MouseEvent } from 'react'
import { Menu } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer'
import { SectionNav } from './SectionNav'

/** Burger menu for small screens: the household navigation in a left-side drawer. */
export function MobileNavDrawer({ householdId }: { householdId: string }) {
  const [open, setOpen] = useState(false)

  // Close on any link click, including the link to the page already shown.
  function closeOnLinkClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('a')) setOpen(false)
  }

  return (
    <Drawer direction="left" open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Öppna meny">
          <Menu aria-hidden />
        </Button>
      </DrawerTrigger>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>Meny</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-1 flex-col overflow-y-auto p-4 pt-0" onClick={closeOnLinkClick}>
          <SectionNav householdId={householdId} />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
