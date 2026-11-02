import { z } from 'zod';
import { Category, Listing } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/respond.js';
import { idParam, objectId } from '../utils/validators.js';

const categoryInput = z.object({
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

export async function listCategories(req, res) {
  const [categories, counts] = await Promise.all([
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }),
    Listing.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
  ]);

  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  const result = categories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    parentId: c.parentId,
    listingCount: countById.get(c.id) ?? 0,
  }));

  for (const child of result.filter((c) => c.parentId)) {
    const parent = result.find((p) => p.id === String(child.parentId));
    if (parent) parent.listingCount += child.listingCount;
  }

  ok(res, result);
}

export async function createCategory(req, res) {
  const data = categoryInput.parse(req.body);
  const category = await Category.create(data);
  ok(res, category, { status: 201 });
}

export async function updateCategory(req, res) {
  const data = categoryInput.partial().parse(req.body);
  const category = await Category.findByIdAndUpdate(idParam(req), data, { returnDocument: 'after', runValidators: true });
  if (!category) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  ok(res, category);
}
