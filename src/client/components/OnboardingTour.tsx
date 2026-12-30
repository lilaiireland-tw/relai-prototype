import { useEffect, useState } from 'react'
import { BookOpen, Camera, Settings, Sparkles, X } from 'lucide-react'

const STORAGE_KEY_PREFIX = 'relai:onboarding-tour:v1:'

const TOUR_STEPS = [
  {
    icon: Sparkles,
    title: '歡迎來到 ReLai',
    description: '這裡會顯示你今天的複習進度與連續學習天數。完成每日目標，一步步累積英文語感。',
  },
  {
    icon: BookOpen,
    title: '翻面複習單字卡',
    description: '到「單字卡」查看釋義、音標、愛爾蘭用法與例句，支援發音與收藏。翻面後記得按「完成複習」，才會計入今日進度。',
  },
  {
    icon: Camera,
    title: '用 AI 建立你的單字',
    description: '到「AI 辨識」拍照上傳圖片，或貼上英文文字，系統會自動整理並建立成專屬單字卡。',
  },
  {
    icon: Settings,
    title: '個人化設定與離線複習',
    description: '在「設定」可調整每日目標、時區、英文級別與口音。已載入的字卡也能離線複習，恢復連線後會自動同步。',
  },
] as const

export function getOnboardingTourStorageKey(userId: string) {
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

export function shouldAutoOpenOnboardingTour(userId: string, totalReviews: number): boolean {
  return totalReviews === 0 && !hasCompletedOnboardingTour(userId)
}

export default function OnboardingTour({
  userId,
  onClose,
}: {
  userId: string
  onClose: () => void
}) {
  const [stepIndex, setStepIndex] = useState(0)
  const step = TOUR_STEPS[stepIndex]
  const Icon = step.icon
  const isFirst = stepIndex === 0
  const isLast = stepIndex === TOUR_STEPS.length - 1

  function finish() {
    markOnboardingTourCompleted(userId)
    onClose()
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        markOnboardingTourCompleted(userId)
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [userId, onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <div className="animate-pop-in w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-irish-green/10 px-3 py-1 text-xs font-semibold text-irish-green">
            新手教學 {stepIndex + 1} / {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={finish}
            aria-label="略過新手教學"
            className="flex h-8 w-8 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-card-gray hover:text-text-primary"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-irish-green/10 text-irish-green">
            <Icon size={32} strokeWidth={2} />
          </div>
          <h2 id="onboarding-tour-title" className="mt-5 text-lg font-bold text-text-primary">
            {step.title}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
            {step.description}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden="true">
          {TOUR_STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-1.5 rounded-full transition-all ${
                index === stepIndex ? 'w-6 bg-irish-green' : 'w-1.5 bg-gray-200'
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center gap-2.5">
          {isFirst ? (
            <button
              type="button"
              onClick={finish}
              className="h-11 flex-1 rounded-xl border border-gray-200 text-sm font-medium text-text-secondary transition-colors hover:bg-card-gray"
            >
              略過
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex(value => value - 1)}
              className="h-11 flex-1 rounded-xl border border-gray-200 text-sm font-medium text-text-primary transition-colors hover:bg-card-gray"
            >
              上一步
            </button>
          )}
          {isLast ? (
            <button
              type="button"
              onClick={finish}
              className="h-11 flex-1 rounded-xl bg-irish-green text-sm font-semibold text-white transition-colors hover:bg-irish-green-dark"
            >
              開始學習
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex(value => value + 1)}
              className="h-11 flex-1 rounded-xl bg-irish-green text-sm font-semibold text-white transition-colors hover:bg-irish-green-dark"
            >
              下一步
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
