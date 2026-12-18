import { getLocale, isMessageKey, t, type MessageKey } from '@/i18n';
import type { ApiError } from './api';

/**
 * Exact server messages (apps/server) that have a dedicated translation. The server's codes are coarse
 * (e.g. CONFLICT covers "Email already registered" and "Cannot remove the last owner"), so these keep the detail.
 */
const SPECIFIC: Record<string, MessageKey> = {
  'Invalid email or password': 'apiError.invalidLogin',
  'Invalid password': 'apiError.invalidPassword',
  'Email already registered': 'apiError.emailRegistered',
  'Email already in use': 'apiError.emailInUse',
  'A goal with this name already exists': 'apiError.goalNameTaken',
  'User not found': 'apiError.userNotFound',
  'You are already a member': 'apiError.alreadyMemberSelf',
  'User is already a member': 'apiError.alreadyMember',
  'Cannot remove the last owner': 'apiError.lastOwner',
  'Website not found': 'apiError.websiteNotFound',
  'Goal not found': 'apiError.goalNotFound',
  'Member not found': 'apiError.memberNotFound',
  'Insufficient role': 'apiError.insufficientRole',
};

/**
 * User-facing text for an API error: a translated specific message when the server text is known; otherwise
 * the server's own (English) text in English, or a translated generic message for its code in other locales;
 * finally the raw server message for unknown codes.
 *
 * Trade-off: outside English (e.g. uz), detailed server text that is not in SPECIFIC is replaced by the generic
 * message for its code (VALIDATION_ERROR -> "Ba'zi ma'lumotlar noto'g'ri…"), so some detail is lost. Add the
 * message to SPECIFIC (plus en/uz keys) when that detail matters to users.
 */
export function apiErrorMessage(error: ApiError): string {
  const specific = SPECIFIC[error.message];
  if (specific) return t(specific);
  const codeKey = `apiError.code.${error.code}`;
  const known = isMessageKey(codeKey);
  if (error.message && (getLocale() === 'en' || !known)) return error.message;
  return known ? t(codeKey) : error.message || t('common.error.generic');
}
