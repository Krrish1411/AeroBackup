import {
  Calendar,
  Download,
  FileText,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Mic,
  Package,
  Phone,
  Users,
} from 'lucide-react';
import type { BackupCategoryId } from '../../bridge/types';

export interface BackupCategoryDef {
  id: BackupCategoryId;
  label: string;
  desc: string;
  icon: typeof ImageIcon;
  badge?: string;
  badgeTone?: 'accent' | 'neutral' | 'warn';
  tier2?: boolean;
}

export const PACKING_PROFILES = [
  { id: '1', label: 'Fast' },
  { id: '6', label: 'Balanced' },
  { id: '12', label: 'Smallest File' },
] as const;

export const BACKUP_CATEGORIES: BackupCategoryDef[] = [
  {
    id: 'photos',
    label: 'Photos & Camera',
    desc: 'Camera roll, screenshots & albums',
    icon: ImageIcon,
    badge: 'Saves Space',
    badgeTone: 'accent',
  },
  {
    id: 'videos',
    label: 'Videos',
    desc: 'Recorded & saved video clips',
    icon: Film,
    badge: 'Original Quality',
    badgeTone: 'neutral',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Media & Chats',
    desc: 'Photos, voice notes & local chat backup',
    icon: MessageSquare,
    badge: 'In-Place Restore',
    badgeTone: 'accent',
  },
  {
    id: 'contacts',
    label: 'Contacts',
    desc: 'Phone numbers & email contacts',
    icon: Users,
  },
  {
    id: 'calls',
    label: 'Call History',
    desc: 'Recent incoming & outgoing calls',
    icon: Phone,
  },
  {
    id: 'calendar',
    label: 'Calendar Events',
    desc: 'Local reminders & schedules',
    icon: Calendar,
  },
  {
    id: 'docs',
    label: 'Documents & PDFs',
    desc: 'Files in Documents folder',
    icon: FileText,
  },
  {
    id: 'downloads',
    label: 'Downloads',
    desc: 'Saved files from Downloads',
    icon: Download,
  },
  {
    id: 'recordings',
    label: 'Voice Recordings',
    desc: 'Saved audio & call recordings',
    icon: Mic,
  },
  {
    id: 'custom_folders',
    label: 'Custom Folders',
    desc: 'Pick extra folders to keep safe',
    icon: FolderPlus,
  },
  {
    id: 'apks',
    label: 'Installed Apps (APK)',
    desc: 'App installers for offline reinstall',
    icon: Package,
  },
  {
    id: 'app_blueprint',
    label: 'App List Blueprint',
    desc: 'List of installed apps for quick rebuild',
    icon: Layers,
  },
  {
    id: 'sms',
    label: 'SMS Text Messages',
    desc: 'Requires Advanced Mode (Shizuku)',
    icon: MessageSquare,
    badge: 'Advanced Mode',
    badgeTone: 'warn',
    tier2: true,
  },
  {
    id: 'app_data',
    label: 'App Data Folders',
    desc: 'App & game data (Shizuku)',
    icon: Lock,
    badge: 'Advanced Mode',
    badgeTone: 'warn',
    tier2: true,
  },
];
