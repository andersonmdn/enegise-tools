import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import SrdValidationKitPage from '@/features/srd-validation-kit'
import { KIT_FOLDER, KIT_SCENARIOS, kitUrl } from '@/features/srd-validation-kit/scenarios'

/** Página do kit (só links estáticos) e abertura de cada arquivo do kit pela interface do laboratório. */

const FOLDER = path.resolve(import.meta.dirname, '../../../public', KIT_FOLDER)

describe('página do kit de validação', () => {
  it('lista os seis cenários com links de download relativos à base, sem campo de upload', () => {
    render(
      <MemoryRouter>
        <SrdValidationKitPage />
      </MemoryRouter>,
    )
    const cards = screen.getAllByTestId('kit-scenario')
    expect(cards).toHaveLength(KIT_SCENARIOS.length)
    const base = import.meta.env.BASE_URL
    KIT_SCENARIOS.forEach((scenario, index) => {
      const link = within(cards[index]).getByRole('link', { name: scenario.file })
      expect(link.getAttribute('href')).toBe(kitUrl(base, scenario.file))
      expect(link.getAttribute('download')).toBe(scenario.file)
    })
    expect(screen.getAllByRole('link', { name: /Imagem de teste/ })).toHaveLength(2)
    expect(document.querySelector('input')).toBeNull()
  })

  it('kitUrl respeita a base do GitHub Pages', () => {
    expect(kitUrl('/enegise-tools/', 'a.srd')).toBe('/enegise-tools/validation/datawindow/a.srd')
    expect(kitUrl('/enegise-tools', 'a.srd')).toBe('/enegise-tools/validation/datawindow/a.srd')
  })
})

describe('arquivos do kit abertos no laboratório', () => {
  it.each(KIT_SCENARIOS.map((scenario) => [scenario.file]))('%s abre e desenha todos os controles', async (file) => {
    const user = userEvent.setup()
    render(<SrdReaderLabPage />)
    await user.upload(screen.getByLabelText('Arquivo SRD'), new File([readFileSync(path.join(FOLDER, file))], file))
    await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
    const canvas = within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
    expect(canvas.getAllByRole('button').length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
