import { type Filter } from "mongodb";
import { getCategoriesCollection, getListingsCollection } from "../../config";
import {
  ApiError,
  buildRefOrConditions,
  escapeRegex,
  toObjectId,
} from "../../utils";
import type { ICategory } from "./categories.interface";

const listCategories = async (includeInactive = false) => {
  const categories = getCategoriesCollection();
  const filter: Filter<ICategory> = includeInactive ? {} : { isActive: true };
  return categories.find(filter).sort({ name: 1 }).toArray();
};

const createCategory = async (payload: {
  name: string;
  description: string;
  image: string;
  isActive: boolean;
}) => {
  const categories = getCategoriesCollection();

  const existing = await categories.findOne({
    name: new RegExp(`^${escapeRegex(payload.name)}$`, "i"),
  });
  if (existing) {
    throw new ApiError(409, "A category with this name already exists");
  }

  const doc: ICategory = {
    name: payload.name,
    description: payload.description,
    image: payload.image,
    isActive: payload.isActive,
    createdAt: new Date(),
  };

  const result = await categories.insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

const updateCategory = async (
  id: string,
  payload: Partial<{
    name: string;
    description: string;
    image: string;
    isActive: boolean;
  }>
) => {
  const categories = getCategoriesCollection();
  const objectId = toObjectId(id, "category ID");

  if (payload.name) {
    const duplicate = await categories.findOne({
      _id: { $ne: objectId },
      name: new RegExp(`^${escapeRegex(payload.name)}$`, "i"),
    });
    if (duplicate) {
      throw new ApiError(409, "Another category with this name already exists");
    }
  }

  const updated = await categories.findOneAndUpdate(
    { _id: objectId },
    { $set: payload },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new ApiError(404, "Category not found");
  }

  return updated;
};

const deleteCategory = async (id: string) => {
  const categories = getCategoriesCollection();
  const objectId = toObjectId(id, "category ID");

  const existing = await categories.findOne({ _id: objectId });
  if (!existing) {
    throw new ApiError(404, "Category not found");
  }

  const referencedCount = await getListingsCollection().countDocuments(
    buildRefOrConditions("categoryId", id)
  );
  if (referencedCount > 0) {
    throw new ApiError(
      400,
      `Cannot delete category because ${referencedCount} listing(s) reference it`
    );
  }

  await categories.deleteOne({ _id: objectId });
  return existing;
};

export const categoriesService = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
