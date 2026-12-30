const STORAGE_KEY_PREFIX = 'relai:onboarding-tour:v1:'

function getOnboardingTourStorageKey(userId: string) {
  return `${STORAGE_KEY_PREFIX}${userId}`
}

export function hasCompletedOnboardingTour(userId: string): boolean {
  try {
    return window.localStorage.getItem(getOnboardingTourStorageKey(userId)) === 'done'
  } catch {
    return false
  }
}

export function markOnboardingTourCompleted(userId: string): void {
  try {
    window.localStorage.setItem(getOnboardingTourStorageKey(userId), 'done')
  } catch {
    // Ignore storage access errors so the user can always continue using the app.
  }
}
