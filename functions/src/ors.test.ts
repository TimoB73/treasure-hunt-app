import { describe, expect, it } from 'vitest'
import { orsError } from './errors.js'
import { distanceMatrix, estimateDistanceMatrix } from './ors.js'

const points = [
  { lat: 52.0, lng: 13.0 },
  { lat: 52.01, lng: 13.0 },
]

describe('distanceMatrix', () => {
  it('nimmt die Weglängen von OpenRouteService, wenn der Dienst antwortet', async () => {
    const result = await distanceMatrix(points, 'foot', 'key', async () => [
      [0, 1500],
      [1500, 0],
    ])
    expect(result).toEqual({ matrix: [[0, 1500], [1500, 0]], estimated: false })
  })

  it('schätzt aus der Luftlinie, wenn OpenRouteService ausfällt (z. B. HTTP 410)', async () => {
    const result = await distanceMatrix(points, 'foot', 'key', async () => {
      throw orsError(410, 'Deprecated HeiGIT API URL')
    })
    expect(result.estimated).toBe(true)
    // gut 1,1 km Luftlinie × 1,3 Umwegfaktor
    expect(result.matrix[0][1]).toBeGreaterThan(1400)
    expect(result.matrix[0][1]).toBeLessThan(1500)
  })

  it('Schätzung ist symmetrisch und ohne Weg zu sich selbst', () => {
    const m = estimateDistanceMatrix(points, 'bike')
    expect(m[0][0]).toBe(0)
    expect(m[0][1]).toBeCloseTo(m[1][0])
  })
})
