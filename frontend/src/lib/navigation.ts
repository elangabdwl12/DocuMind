import { type TextKey } from '@/lib/i18n';
import { FileText, LayoutDashboard, MessagesSquare, ScanSearch, Settings, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: TextKey;
  icon: LucideIcon;
}

/** Menu sidebar. */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'Documents', icon: FileText },
  { to: '/ask', label: 'Ask', icon: MessagesSquare },
  { to: '/search', label: 'Search', icon: ScanSearch },
  { to: '/team', label: 'Team', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];
