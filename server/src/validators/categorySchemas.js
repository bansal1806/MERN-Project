import { z } from 'zod';
import { objectId } from '../utils/validators.js';

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug can have letters, numbers and dashes'),
  parentId: objectId.nullable().optional(),
  icon: z.string().max(10).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();
