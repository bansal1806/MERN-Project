import { Category, Listing } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';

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
  const category = await Category.create(req.body);
  ok(res, category, { status: 201 });
}

export async function updateCategory(req, res) {
  const category = await Category.findByIdAndUpdate(req.params.id, req.body, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!category) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
  ok(res, category);
}

export async function listAllCategories(req, res) {
  ok(res, await Category.find().sort({ sortOrder: 1, name: 1 }));
}
