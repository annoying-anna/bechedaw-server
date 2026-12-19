import { ObjectId, type Filter, type Sort } from "mongodb";
import {
  getCategoriesCollection,
  getListingsCollection,
  getOrdersCollection,
} from "../../config";
import type { IAuthUser } from "../users/users.interface";
import { notificationsService } from "../notifications/notifications.service";
import {
  ApiError,
  buildRefOrConditions,
  escapeRegex,
  slugify,
  toObjectId,
} from "../../utils";
import type {
  IListing,
  ListingCondition,
  ListingStatus,
} from "./listings.interface";

export interface ListingQueryParams {
  search?: string;
  category?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
  isFeatured?: boolean;
  sellerId?: string;
  status?: ListingStatus;
  sort: "newest" | "price_asc" | "price_desc" | "popular";
  page: number;
  limit: number;
}

const getSortSpec = (
  sort: ListingQueryParams["sort"]
): Sort => {
  switch (sort) {
    case "price_asc":
      return { price: 1, createdAt: -1 };
    case "price_desc":
      return { price: -1, createdAt: -1 };
    case "popular":
      return { views: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
};

const resolveCategoryFilter = async (
  categoryInput: string
): Promise<Array<ObjectId | string> | null> => {
  const categories = getCategoriesCollection();

  if (ObjectId.isValid(categoryInput)) {
    return [new ObjectId(categoryInput), categoryInput];
  }

  const targetSlug = slugify(categoryInput);
  const allCategories = await categories.find({}).toArray();
  const matched = allCategories.find(
    (cat) =>
      cat.name.toLowerCase() === categoryInput.toLowerCase() ||
      slugify(cat.name) === targetSlug
  );

  if (!matched?._id) {
    return null;
  }

  return [matched._id, String(matched._id)];
};

const buildListingFilter = async (
  query: ListingQueryParams,
  isAdminView: boolean
): Promise<Filter<IListing> | null> => {
  const andConditions: Filter<IListing>[] = [];

  if (isAdminView) {
    if (query.status) {
      andConditions.push({ status: query.status });
    }
    if (query.sellerId) {
      andConditions.push({ sellerId: query.sellerId });
    }
  } else {
    andConditions.push({ status: { $in: ["approved", "active"] } });
    andConditions.push({ isDeleted: { $ne: true } });
  }

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), "i");
    andConditions.push({
      $or: [{ title: safeRegex }, { description: safeRegex }],
    });
  }

  const categoryParam = query.category || query.categoryId;
  if (categoryParam) {
    const matchedIds = await resolveCategoryFilter(categoryParam);
    if (!matchedIds) {
      return null;
    }
    andConditions.push({ categoryId: { $in: matchedIds } });
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: { $gte?: number; $lte?: number } = {};
    if (query.minPrice !== undefined) priceFilter.$gte = query.minPrice;
    if (query.maxPrice !== undefined) priceFilter.$lte = query.maxPrice;
    andConditions.push({ price: priceFilter });
  }

  if (query.condition) {
    andConditions.push({ condition: query.condition });
  }

  if (query.location) {
    andConditions.push({
      location: new RegExp(escapeRegex(query.location), "i"),
    });
  }

  if (query.isFeatured !== undefined) {
    andConditions.push({ isFeatured: query.isFeatured });
  }

  if (andConditions.length === 0) {
    return {};
  }

  return andConditions.length === 1
    ? andConditions[0]
    : { $and: andConditions };
};

const queryListings = async (
  query: ListingQueryParams,
  isAdminView = false
) => {
  const filter = await buildListingFilter(query, isAdminView);

  if (filter === null) {
    return {
      data: [],
      meta: {
        page: query.page,
        limit: query.limit,
        total: 0,
        totalPages: 1,
      },
    };
  }

  const listings = getListingsCollection();
  const skip = (query.page - 1) * query.limit;
  const sortSpec = getSortSpec(query.sort);

  const [data, total] = await Promise.all([
    listings.find(filter).sort(sortSpec).skip(skip).limit(query.limit).toArray(),
    listings.countDocuments(filter),
  ]);

  return {
    data,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
};

const getFeaturedListings = async (limit = 8) => {
  const listings = getListingsCollection();
  return listings
    .find({
      status: { $in: ["approved", "active"] },
      isFeatured: true,
      isDeleted: { $ne: true },
    })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 24))
    .toArray();
};

const getListingById = async (id: string, viewer?: IAuthUser) => {
  const listings = getListingsCollection();
  const objectId = toObjectId(id, "listing ID");

  const existing = await listings.findOne({
    _id: objectId,
    isDeleted: { $ne: true },
  });

  if (!existing) {
    throw new ApiError(404, "Listing not found");
  }

  const isPublic =
    existing.status === "approved" || existing.status === "active";
  const isAdmin = viewer?.role === "admin";
  const isOwner = viewer && String(existing.sellerId) === viewer.id;

  if (!isPublic && !isAdmin && !isOwner) {
    throw new ApiError(404, "Listing not found");
  }

  if (isPublic) {
    const updated = await listings.findOneAndUpdate(
      { _id: objectId },
      { $inc: { views: 1 } },
      { returnDocument: "after" }
    );
    return updated ?? existing;
  }

  return existing;
};

const getMyListings = async (sellerId: string) => {
  const listings = getListingsCollection();
  return listings
    .find({
      sellerId,
      isDeleted: { $ne: true },
    })
    .sort({ createdAt: -1 })
    .toArray();
};

const ensureCategoryExists = async (categoryId: string) => {
  const catObjectId = toObjectId(categoryId, "category ID");
  const category = await getCategoriesCollection().findOne({
    _id: catObjectId,
  });
  if (!category) {
    throw new ApiError(400, "Selected category does not exist");
  }
  return category;
};

const createListing = async (
  sellerId: string,
  payload: {
    title: string;
    description: string;
    images: string[];
    price: number;
    categoryId: string;
    condition: ListingCondition;
    location: string;
  }
) => {
  await ensureCategoryExists(payload.categoryId);

  const now = new Date();
  const doc: IListing = {
    title: payload.title,
    description: payload.description,
    images: payload.images,
    price: payload.price,
    categoryId: payload.categoryId,
    condition: payload.condition,
    location: payload.location,
    sellerId,
    status: "pending",
    isFeatured: false,
    views: 0,
    isDeleted: false,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getListingsCollection().insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

const updateListing = async (
  id: string,
  actor: IAuthUser,
  payload: Partial<{
    title: string;
    description: string;
    images: string[];
    price: number;
    categoryId: string;
    condition: ListingCondition;
    location: string;
  }>
) => {
  const listings = getListingsCollection();
  const objectId = toObjectId(id, "listing ID");

  const existing = await listings.findOne({
    _id: objectId,
    isDeleted: { $ne: true },
  });

  if (!existing) {
    throw new ApiError(404, "Listing not found");
  }

  const isAdmin = actor.role === "admin";
  const isOwner = String(existing.sellerId) === actor.id;
  if (!isAdmin && !isOwner) {
    throw new ApiError(403, "Forbidden: you can only edit your own listings");
  }

  if (payload.categoryId !== undefined) {
    await ensureCategoryExists(payload.categoryId);
  }

  // Prevent destructive edits when confirmed/shipped/delivered orders exist
  const confirmedOrdersCount = await getOrdersCollection().countDocuments({
    ...buildRefOrConditions("listingId", id),
    status: { $in: ["confirmed", "shipped", "delivered"] },
  });

  if (confirmedOrdersCount > 0) {
    const changingPrice =
      payload.price !== undefined && payload.price !== existing.price;
    const changingCategory =
      payload.categoryId !== undefined &&
      payload.categoryId !== String(existing.categoryId);
    const changingCondition =
      payload.condition !== undefined &&
      payload.condition !== existing.condition;

    if (changingPrice || changingCategory || changingCondition) {
      throw new ApiError(
        400,
        "Cannot change price, category, or condition on a listing with confirmed orders"
      );
    }
  }

  const updated = await listings.findOneAndUpdate(
    { _id: objectId },
    {
      $set: {
        ...payload,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return updated;
};

const deleteListing = async (id: string, actor: IAuthUser) => {
  const listings = getListingsCollection();
  const objectId = toObjectId(id, "listing ID");

  const existing = await listings.findOne({
    _id: objectId,
    isDeleted: { $ne: true },
  });

  if (!existing) {
    throw new ApiError(404, "Listing not found");
  }

  const isAdmin = actor.role === "admin";
  const isOwner = String(existing.sellerId) === actor.id;
  if (!isAdmin && !isOwner) {
    throw new ApiError(403, "Forbidden: you can only delete your own listings");
  }

  const orderCount = await getOrdersCollection().countDocuments(
    buildRefOrConditions("listingId", id)
  );

  if (orderCount > 0) {
    const archived = await listings.findOneAndUpdate(
      { _id: objectId },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          isFeatured: false,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );
    return { archived: true, listing: archived };
  }

  await listings.deleteOne({ _id: objectId });
  return { archived: false, listing: existing };
};

const updateListingStatus = async (id: string, status: ListingStatus) => {
  const objectId = toObjectId(id, "listing ID");
  const updated = await getListingsCollection().findOneAndUpdate(
    { _id: objectId, isDeleted: { $ne: true } },
    {
      $set: {
        status,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new ApiError(404, "Listing not found");
  }

  if (status === "approved" || status === "active" || status === "rejected") {
    const approved = status === "approved" || status === "active";
    await notificationsService.createNotification({
      userId: String(updated.sellerId),
      type: approved ? "listing_approved" : "listing_rejected",
      title: approved ? "Listing Approved" : "Listing Rejected",
      message: approved
        ? `Your listing "${updated.title}" has been approved and is now live.`
        : `Your listing "${updated.title}" was rejected by moderation. Please review and update it.`,
      link: approved
        ? `/listings/${String(updated._id)}`
        : `/dashboard/seller/listings`,
    });
  }

  return updated;
};

const toggleListingFeature = async (
  id: string,
  explicitIsFeatured?: boolean
) => {
  const listings = getListingsCollection();
  const objectId = toObjectId(id, "listing ID");

  const existing = await listings.findOne({
    _id: objectId,
    isDeleted: { $ne: true },
  });

  if (!existing) {
    throw new ApiError(404, "Listing not found");
  }

  const nextFeatured =
    explicitIsFeatured !== undefined
      ? explicitIsFeatured
      : !existing.isFeatured;

  const updated = await listings.findOneAndUpdate(
    { _id: objectId },
    {
      $set: {
        isFeatured: nextFeatured,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return updated;
};

export const listingsService = {
  queryListings,
  getFeaturedListings,
  getListingById,
  getMyListings,
  createListing,
  updateListing,
  deleteListing,
  updateListingStatus,
  toggleListingFeature,
};
