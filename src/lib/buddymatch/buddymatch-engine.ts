// ==============================================================================
// SWIGGY CAMPUS CIRCLES - CAMPUS BUDDYMATCH ENGINE
// Deterministic compatibility scoring engine for campus group discovery
// ==============================================================================

export interface StudentPreferences {
  userId: string;
  college: string;
  preferredMealWindow: 'Lunch' | 'Dinner' | 'Both' | 'LateNight';
  preferredDays: string[];
  budgetMinPaise: number;
  budgetMaxPaise: number;
  cuisineInterests: string[];
  dietaryPref: 'VEG' | 'NON_VEG' | 'BOTH';
}

export interface CircleCandidate {
  circleId: string;
  name: string;
  college: string;
  mealWindow: 'Lunch' | 'Dinner' | 'Both' | 'LateNight';
  budgetMinPaise: number;
  budgetMaxPaise: number;
  cuisineTags: string[];
  memberCount: number;
  maxCapacity: number;
  isDiscoverable: boolean;
  /** Circle's dietary stance; absent ⇒ unknown (not penalized for it). */
  dietaryPref?: 'VEG' | 'NON_VEG' | 'BOTH';
  /** Days the circle orders; absent/empty ⇒ unknown (not penalized). */
  activeDays?: string[];
}

export interface CompatibilityResult {
  circleId: string;
  circleName: string;
  score: number; // 0 to 100
  explanation: string;
  isCompatible: boolean;
}

export function calculateBuddyMatchCompatibility(
  student: StudentPreferences,
  circle: CircleCandidate
): CompatibilityResult {
  if (!circle.isDiscoverable) {
    return {
      circleId: circle.circleId,
      circleName: circle.name,
      score: 0,
      explanation: 'Circle is private or not discoverable.',
      isCompatible: false,
    };
  }

  // Same college check
  if (student.college !== circle.college) {
    return {
      circleId: circle.circleId,
      circleName: circle.name,
      score: 0,
      explanation: 'Different campus restriction.',
      isCompatible: false,
    };
  }

  let score = 50; // Base campus match
  const reasons: string[] = ['Same campus'];

  // Meal window overlap
  if (student.preferredMealWindow === 'Both' || circle.mealWindow === 'Both' || student.preferredMealWindow === circle.mealWindow) {
    score += 25;
    reasons.push(`Matching ${circle.mealWindow} window`);
  } else {
    score -= 20;
  }

  // Budget: TRUE range overlap, not midpoint distance. Overlapping ranges
  // (200–500 vs 450–900) are compatible even when midpoints are far apart;
  // disjoint ranges are penalized by their gap, not midpoint distance.
  const overlapPaise = Math.max(
    0,
    Math.min(student.budgetMaxPaise, circle.budgetMaxPaise) -
      Math.max(student.budgetMinPaise, circle.budgetMinPaise)
  );
  const gapPaise =
    overlapPaise > 0
      ? 0
      : Math.max(
          0,
          Math.max(student.budgetMinPaise, circle.budgetMinPaise) -
            Math.min(student.budgetMaxPaise, circle.budgetMaxPaise)
        );

  if (overlapPaise > 0) {
    score += 15;
    reasons.push('Overlapping budget ranges');
  } else if (gapPaise <= 5000) { // ≤ ₹50 gap
    score += 5;
    reasons.push('Nearly overlapping budget ranges');
  } else {
    score -= 15;
  }

  // Dietary compatibility (only when the circle declares a stance).
  if (circle.dietaryPref && circle.dietaryPref !== 'BOTH' && student.dietaryPref !== 'BOTH') {
    if (student.dietaryPref === circle.dietaryPref) {
      score += 5;
      reasons.push(`Matching ${student.dietaryPref === 'VEG' ? 'vegetarian' : 'non-vegetarian'} preference`);
    } else {
      score -= 30;
      reasons.push('Conflicting dietary preference with this circle');
    }
  }

  // Active-days overlap (only when both sides declare days).
  if (
    circle.activeDays &&
    circle.activeDays.length > 0 &&
    student.preferredDays &&
    student.preferredDays.length > 0
  ) {
    const studentDays = new Set(student.preferredDays.map((d) => d.toLowerCase()));
    const commonDays = circle.activeDays.filter((d) => studentDays.has(d.toLowerCase()));
    if (commonDays.length === 0) {
      score -= 25;
      reasons.push('No common ordering days');
    } else {
      score += 5;
      reasons.push(`Shared ordering days: ${commonDays.join(', ')}`);
    }
  }

  // Cuisine interest overlap
  const commonCuisines = circle.cuisineTags.filter((c) =>
    student.cuisineInterests.some((sc) => sc.toLowerCase() === c.toLowerCase())
  );
  if (commonCuisines.length > 0) {
    score += 10;
    reasons.push(`Shared cuisine interest: ${commonCuisines.join(', ')}`);
  }

  // Capacity check
  if (circle.memberCount >= circle.maxCapacity) {
    return {
      circleId: circle.circleId,
      circleName: circle.name,
      score: 0,
      explanation: 'Circle is currently at full capacity.',
      isCompatible: false,
    };
  }

  // Clamp score between 0 and 100
  const finalScore = Math.max(0, Math.min(100, score));

  return {
    circleId: circle.circleId,
    circleName: circle.name,
    score: finalScore,
    explanation: `Good match: ${reasons.join(' and ')}.`,
    isCompatible: finalScore >= 60,
  };
}
