import { Link } from 'react-router-dom'

export function RootError() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <p role="alert">Något gick fel.</p>
      <Link to="/" className="underline">
        Till startsidan
      </Link>
    </main>
  )
}
