import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Tests read the committed .env.example so `env` can be imported at module load.
  const testEnv = mode === 'test' ? loadEnv('test', process.cwd(), 'VITE_') : {}
  const exampleEnv = mode === 'test' ? parseDotenv() : {}

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['src/test/setup.ts'],
      css: false,
      exclude: ['e2e/**', 'node_modules/**'],
      env: { ...exampleEnv, ...testEnv },
    },
  }
})

function parseDotenv(): Record<string, string> {
  const file = path.resolve(import.meta.dirname, '.env.example')
  const out: Record<string, string> = {}
  for (const line of readFileSafe(file).split(/\r?\n/)) {
    const match = /^\s*(VITE_[A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (match?.[1] !== undefined) out[match[1]] = match[2] ?? ''
  }
  return out
}

function readFileSafe(file: string): string {
  return fs.readFileSync(file, 'utf8')
}
