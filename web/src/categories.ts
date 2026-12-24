import { AlarmClock, BookOpenCheck, Bug, Ghost, MessagesSquare, NotebookPen, Video, type LucideIcon } from 'lucide-react';
import type { CategoryKey } from '../../shared';

/** Pastels all keep ink text above 7:1 contrast. */
export const LOOK: Record<CategoryKey, { icon: LucideIcon; color: string }> = {
  LATE_TO_CLASS: { icon: AlarmClock, color: '#fff0a0' },
  ASSIGNMENTS: { icon: NotebookPen, color: '#d9c2ff' },
  EXAMS: { icon: BookOpenCheck, color: '#f8c8e4' },
  GROUP_WORK: { icon: MessagesSquare, color: '#d6f8d7' },
  CODING: { icon: Bug, color: '#cde8ff' },
  MEETINGS: { icon: Video, color: '#ffd9b8' },
  GENERAL: { icon: Ghost, color: '#ffffff' },
};
