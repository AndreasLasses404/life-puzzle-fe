import { mkdir, writeFile } from 'node:fs/promises'

const url = process.env.API_SPEC_URL ?? 'http://localhost:5212/swagger/v1/swagger.json'
const response = await fetch(url)
if (!response.ok) {
  console.error(`Failed to fetch ${url}: ${response.status}`)
  process.exit(1)
}
const spec = await response.json()
await mkdir('openapi', { recursive: true })
await writeFile('openapi/life-puzzle.json', JSON.stringify(spec, null, 2) + '\n')
console.log(`Wrote openapi/life-puzzle.json from ${url}`)
