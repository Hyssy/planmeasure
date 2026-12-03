import { describe, expect, it } from 'vitest'
import { sharedCookieDomain } from './theme'

describe('theme sharing', () => {
  it('shares the choice across every Cyclo app on cyclogroup.space only', () => {
    expect(sharedCookieDomain('measure.cyclogroup.space')).toBe('.cyclogroup.space')
    expect(sharedCookieDomain('cyclogroup.space')).toBe('.cyclogroup.space')
    expect(sharedCookieDomain('cyclomeasure.space')).toBeNull()
    expect(sharedCookieDomain('evilcyclogroup.space')).toBeNull()
    expect(sharedCookieDomain('localhost')).toBeNull()
  })
})
