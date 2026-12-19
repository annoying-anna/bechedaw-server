import { ObjectId } from "mongodb";
import { ApiError } from "./ApiError";

export const getStringParam = (
  value: string | string[] | undefined,
  paramName = "id"
): string => {
  const resolved = Array.isArray(value) ? value[0] : value;
  if (!resolved || typeof resolved !== "string" || !resolved.trim()) {
    throw new ApiError(400, `Missing or invalid route parameter: ${paramName}`);
  }
  return resolved.trim();
};

export const toObjectId = (id: string, label = "ID"): ObjectId => {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return new ObjectId(id);
};

export const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const buildIdFilter = (id: string): { _id: ObjectId | string } => {
  if (ObjectId.isValid(id)) {
    return { _id: new ObjectId(id) };
  }
  return { _id: id };
};

export const buildIdOrConditions = (id: string) => {
  const conditions: Array<{ _id: ObjectId | string }> = [{ _id: id }];
  if (ObjectId.isValid(id)) {
    conditions.unshift({ _id: new ObjectId(id) });
  }
  return { $or: conditions };
};

export const buildRefOrConditions = (field: string, id: string) => {
  const conditions: Array<Record<string, ObjectId | string>> = [{ [field]: id }];
  if (ObjectId.isValid(id)) {
    conditions.unshift({ [field]: new ObjectId(id) });
  }
  return { $or: conditions };
};

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
