import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

/**
 * Commit curto do código compilado: no GitHub Actions, `GITHUB_SHA` (o commit do deploy);
 * localmente, o `HEAD` do Git; sem nenhum dos dois, `null`. Nunca uma string fixa.
 */
function buildCommit(): string | null {
  const sha = process.env.GITHUB_SHA
  if (sha) return sha.slice(0, 7)
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null
  } catch {
    return null
  }
}

/**
 * Build local com alterações não commitadas: o hash do `HEAD` não descreve o código compilado.
 * No GitHub Actions o checkout é limpo (`false`).
 */
function buildDirty(): boolean {
  if (process.env.GITHUB_SHA) return false
  try {
    return execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() !== ''
  } catch {
    return false
  }
}

export default defineConfig({
  plugins: [react()],
  // Identificação do build exibida no DataWindow Editor (Beta); ver `src/features/datawindow-srd-reader-lab/build-info.ts`.
  define: {
    __BUILD_COMMIT__: JSON.stringify(buildCommit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __BUILD_CI__: JSON.stringify(process.env.GITHUB_ACTIONS === 'true'),
    __BUILD_DIRTY__: JSON.stringify(buildDirty()),
  },
  base: '/enegise-tools/',
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    environmentMatchGlobs: [
      ['tests/**/*.test.tsx', 'jsdom'],
      ['tests/**/*.test.ts', 'node'],
    ],
  },
})
