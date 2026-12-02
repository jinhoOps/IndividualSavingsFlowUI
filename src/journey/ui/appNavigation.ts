import type { JourneyApp } from '../routes';

export interface AppNavigationItem {
  id: JourneyApp;
  accessibleLabel: string;
  availability: 'available' | 'readiness';
}

export const APP_NAV_ITEMS: ReadonlyArray<AppNavigationItem> = [
  { id: 'main', accessibleLabel: '자금 흐름 (Main)', availability: 'available' },
  { id: 'simulation', accessibleLabel: '미래 성장 (Simulation)', availability: 'available' },
  { id: 'portfolio', accessibleLabel: '투자 배분 (Portfolio)', availability: 'available' },
  { id: 'lounge', accessibleLabel: '커뮤니티 (Lounge)', availability: 'available' },
];
