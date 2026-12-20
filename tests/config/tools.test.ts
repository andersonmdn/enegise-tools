import { describe, it, expect } from 'vitest'
import { TOOLS } from '@/config/tools'

describe('TOOLS registry', () => {
  it('every tool has required fields', () => {
    for (const tool of TOOLS) {
      expect(tool.id, `${tool.id} missing id`).toBeTruthy()
      expect(tool.name, `${tool.id} missing name`).toBeTruthy()
      expect(tool.description, `${tool.id} missing description`).toBeTruthy()
      expect(tool.path, `${tool.id} missing path`).toBeTruthy()
      expect(tool.icon, `${tool.id} missing icon`).toBeTruthy()
      expect(['available', 'in-development']).toContain(tool.status)
      expect(['documentation', 'development', 'productivity', 'quality']).toContain(tool.category)
      expect(Array.isArray(tool.keywords)).toBe(true)
    }
  })

  it('all tool IDs are unique', () => {
    const ids = TOOLS.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('all tool paths start with /tools/', () => {
    for (const tool of TOOLS) {
      expect(tool.path).toMatch(/^\/tools\//)
    }
  })

  it('path matches id convention', () => {
    for (const tool of TOOLS) {
      expect(tool.path).toBe(`/tools/${tool.id}`)
    }
  })
})
