import { z } from 'zod';

export const CATEGORIES = {
  MISSING_CLASS: 'Missing Class',
  LATE_ASSIGNMENT: 'Late Assignment',
  MISSED_MEETING: 'Missed Meeting',
  CODING_DISASTER: 'Coding Disaster',
  LATE_ARRIVAL: 'Late Arrival',
  GENERAL: 'General Excuses',
} as const;
export type CategoryKey = keyof typeof CATEGORIES;
export const categoryKeys = Object.keys(CATEGORIES) as [CategoryKey, ...CategoryKey[]];

// Control characters are rejected; line breaks and tabs are allowed.
const clean = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} needs at least ${min} characters`)
    .max(max, `${label} can be at most ${max} characters`)
    // eslint-disable-next-line no-control-regex
    .refine((s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s), `${label} contains invalid characters`);

export const excuseSchema = z.strictObject({
  title: clean(3, 80, 'Title'),
  description: clean(10, 300, 'Description'),
  category: z.enum(categoryKeys, 'Pick a category'),
});
export const reportSchema = z.strictObject({ reason: clean(3, 200, 'Reason') });
export type ExcuseInput = z.infer<typeof excuseSchema>;
