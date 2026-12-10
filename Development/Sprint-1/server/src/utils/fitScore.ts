/**
 * Fit score of an application (UC-007).
 * Each readiness rating (0 to 5) is multiplied by the program's weight for that category.
 * Categories that are "Not assessed" are left out, and the result is scaled to 0-100.
 * Example: Team 4/5 with weight 40, Traction 2/5 with weight 60
 *   -> (4/5 * 40 + 2/5 * 60) / (40 + 60) * 100 = 56
 */
import { Rating } from './readinessRules';

export interface FitPart {
  category: string;
  weight: number;
  rating: number | null;
  points: number | null;
}

export function calculateFitScore(weights: Record<string, number>, ratings: Rating[]) {
  const parts: FitPart[] = [];
  let earned = 0;
  let usedWeight = 0;

  for (const category of Object.keys(weights)) {
    const weight = weights[category] || 0;
    const found = ratings.find((r) => r.category === category);
    const rating = found ? found.rating : null;

    if (rating === null) {
      parts.push({ category, weight, rating: null, points: null });
      continue;
    }
    const points = (rating / 5) * weight;
    earned += points;
    usedWeight += weight;
    parts.push({ category, weight, rating, points: Math.round(points * 10) / 10 });
  }

  // nothing could be scored, e.g. every category was "Not assessed"
  const score = usedWeight > 0 ? Math.round((earned / usedWeight) * 100) : null;
  return { score, parts };
}
