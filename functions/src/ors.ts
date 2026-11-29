import { UserFacingError, orsError } from './errors.js'
import { distanceMeters } from './geo.js'
import type { HuntParams, LatLng } from './types.js'

/** Seit 24.11.2026 – die alte Adresse api.openrouteservice.org antwortet nur noch mit HTTP 410 */
const ORS_BASE = 'https://api.heigit.org/openrouteservice'

const PROFILES: Record<HuntParams['mode'], string> = {
  foot: 'foot-walking',
  bike: 'cycling-regular',
}

/**
 * Weglängen in Metern zwischen allen Punkten (Zeile = von, Spalte = nach).
 * Nicht erreichbare Paare sind Infinity.
 */
export async function fetchDistanceMatrix(points: LatLng[], mode: HuntParams['mode'], apiKey: string): Promise<number[][]> {
  let res: Response
  try {
    res = await fetch(`${ORS_BASE}/v2/matrix/${PROFILES[mode]}`, {
      method: 'POST',
      headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        locations: points.map((p) => [p.lng, p.lat]),
        metrics: ['distance'],
      }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (e) {
    throw new UserFacingError(
      'unavailable',
      'ors_unavailable',
      'OpenRouteService ist gerade nicht erreichbar.',
      `In ein paar Minuten erneut versuchen. (${String(e)})`,
    )
  }
  if (!res.ok) throw orsError(res.status, await res.text())
  const data = (await res.json()) as { distances?: (number | null)[][] }
  if (!data.distances) throw orsError(500, 'Antwort ohne Distanzen')
  return data.distances.map((row) => row.map((d) => (d == null ? Infinity : d)))
}

/** Umwegfaktor: echte Wege sind im Schnitt so viel länger als die Luftlinie */
const DETOUR: Record<HuntParams['mode'], number> = { foot: 1.3, bike: 1.25 }

/** Geschätzte Weglängen aus der Luftlinie – Ersatz, wenn OpenRouteService nicht antwortet */
export function estimateDistanceMatrix(points: LatLng[], mode: HuntParams['mode']): number[][] {
  return points.map((a) => points.map((b) => distanceMeters(a, b) * DETOUR[mode]))
}

/**
 * Weglängen von OpenRouteService; antwortet der Dienst nicht (Ausfall, Kontingent, Schlüssel),
 * wird geschätzt, damit die Jagd trotzdem entsteht. `estimated` zeigt, ob geschätzt wurde.
 */
export async function distanceMatrix(
  points: LatLng[],
  mode: HuntParams['mode'],
  apiKey: string,
  fetchMatrix: typeof fetchDistanceMatrix = fetchDistanceMatrix,
): Promise<{ matrix: number[][]; estimated: boolean }> {
  try {
    return { matrix: await fetchMatrix(points, mode, apiKey), estimated: false }
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error
    console.error(`OpenRouteService nicht nutzbar (${error.reason}) – Weglängen werden geschätzt`, error.message)
    return { matrix: estimateDistanceMatrix(points, mode), estimated: true }
  }
}
