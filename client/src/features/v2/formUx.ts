import { useState, type KeyboardEvent, type RefObject } from 'react'

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function focusField<T extends string>(
  refs: Partial<Record<T, RefObject<HTMLInputElement | HTMLSelectElement | null>>>,
  field?: string,
) {
  if (!field) return
  const target = refs[field as T]?.current
  if (target) {
    target.focus()
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

export function useCapsLockWarning() {
  const [capsLockOn, setCapsLockOn] = useState(false)
  const checkCaps = (event: KeyboardEvent<HTMLInputElement>) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'))
    }
  }
  return { capsLockOn, checkCaps }
}

export function evaluatePasswordStrength(password: string) {
  const hasLength = password.length >= 8
  const hasLetter = /[A-Za-zÀ-ỹ]/.test(password)
  const hasNumber = /[0-9]/.test(password)
  const hasSpecial = /[^A-Za-z0-9À-ỹ\s]/.test(password)
  const score =
    (hasLength ? 1 : 0) +
    (hasLetter && hasNumber ? 1 : 0) +
    (password.length >= 10 && hasSpecial ? 1 : 0)

  const label =
    password.length === 0
      ? ''
      : score <= 1
        ? 'Yếu'
        : score === 2
          ? 'Trung bình'
          : 'Mạnh'

  return {
    score,
    label,
    rules: [
      { ok: hasLength, text: 'Ít nhất 8 ký tự' },
      { ok: hasLetter, text: 'Có ít nhất 1 chữ cái' },
      { ok: hasNumber, text: 'Có ít nhất 1 chữ số' },
    ],
  }
}
