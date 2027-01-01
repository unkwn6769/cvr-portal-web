import { DEMO_WARDS } from './fixtures';
import { demoRepository } from './demoRepository';
import type { SessionResponse } from '../../../shared/schemas';

export const DEMO_SESSION_KEY = 'cvr_demo_session';

export function isDemoAccountEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_DEMO_ACCOUNT === 'true';
}

export function createDemoSession(accountType: 'student' | 'parent'): SessionResponse {
  return {
    authenticated: true,
    account_type: accountType,
    wards: accountType === 'parent' ? DEMO_WARDS : [DEMO_WARDS[0]],
    expires_at: null,
  };
}

export { demoRepository };
