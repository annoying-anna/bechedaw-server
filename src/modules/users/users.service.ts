import { ObjectId, type Filter } from "mongodb";
import { getListingsCollection, getUsersCollection } from "../../config";
import {
  ApiError,
  buildIdOrConditions,
  escapeRegex,
} from "../../utils";
import type { IAuthUser, IUser, SellerStatus, UserRole } from "./users.interface";

const SAFE_USER_PROJECTION = { password: 0 } as const;

const findUserById = async (id: string) => {
  const users = getUsersCollection();
  return users.findOne(buildIdOrConditions(id), {
    projection: SAFE_USER_PROJECTION,
  });
};

const getMyProfile = async (userId: string) => {
  const user = await findUserById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return user;
};

interface UpdateMyProfilePayload {
  name?: string;
  profileImage?: string;
  phone?: string;
  address?: string;
  businessName?: string;
  businessDescription?: string;
}

const updateMyProfile = async (
  authUser: IAuthUser,
  payload: UpdateMyProfilePayload
) => {
  const users = getUsersCollection();
  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (payload.name !== undefined) updateFields.name = payload.name;
  if (payload.profileImage !== undefined) {
    updateFields.profileImage = payload.profileImage;
    updateFields.image = payload.profileImage;
  }
  if (payload.phone !== undefined) updateFields.phone = payload.phone;
  if (payload.address !== undefined) updateFields.address = payload.address;

  // Only sellers can update business information
  if (authUser.role === "seller") {
    if (payload.businessName !== undefined) {
      updateFields.businessName = payload.businessName;
    }
    if (payload.businessDescription !== undefined) {
      updateFields.businessDescription = payload.businessDescription;
    }
  }

  const updated = await users.findOneAndUpdate(
    buildIdOrConditions(authUser.id),
    { $set: updateFields },
    { returnDocument: "after", projection: SAFE_USER_PROJECTION }
  );

  if (!updated) {
    throw new ApiError(404, "User not found");
  }

  return updated;
};

const getWishlist = async (userId: string) => {
  const user = await getMyProfile(userId);
  const wishlistIds = Array.isArray(user.wishlist) ? user.wishlist : [];

  if (wishlistIds.length === 0) {
    return { wishlist: [], listings: [] };
  }

  const objectIds = wishlistIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  const listings = await getListingsCollection()
    .find({
      $or: [
        ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
        { _id: { $in: wishlistIds } },
      ],
      isDeleted: { $ne: true },
    })
    .toArray();

  return {
    wishlist: wishlistIds,
    listings,
  };
};

const addToWishlist = async (userId: string, listingId: string) => {
  const listings = getListingsCollection();
  const listing = await listings.findOne({
    ...buildIdOrConditions(listingId),
    isDeleted: { $ne: true },
    status: { $in: ["approved", "active"] },
  });

  if (!listing) {
    throw new ApiError(404, "Approved listing not found");
  }

  const normalizedId = String(listing._id);
  const users = getUsersCollection();
  const updated = await users.findOneAndUpdate(
    buildIdOrConditions(userId),
    {
      $addToSet: { wishlist: normalizedId },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after", projection: SAFE_USER_PROJECTION }
  );

  if (!updated) {
    throw new ApiError(404, "User not found");
  }

  return { wishlist: updated.wishlist ?? [] };
};

const removeFromWishlist = async (userId: string, listingId: string) => {
  const users = getUsersCollection();
  const updated = await users.findOneAndUpdate(
    buildIdOrConditions(userId),
    {
      $pull: { wishlist: listingId },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after", projection: SAFE_USER_PROJECTION }
  );

  if (!updated) {
    throw new ApiError(404, "User not found");
  }

  return { wishlist: updated.wishlist ?? [] };
};

interface ListUsersQuery {
  search?: string;
  role?: UserRole;
  sellerStatus?: SellerStatus;
  page: number;
  limit: number;
}

const listUsers = async (query: ListUsersQuery) => {
  const users = getUsersCollection();
  const filter: Filter<IUser> = {};

  if (query.role) {
    filter.role = query.role;
  }

  if (query.sellerStatus) {
    filter.sellerStatus = query.sellerStatus;
  }

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: safeRegex }, { email: safeRegex }];
  }

  const skip = (query.page - 1) * query.limit;

  const [data, total] = await Promise.all([
    users
      .find(filter, { projection: SAFE_USER_PROJECTION })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    users.countDocuments(filter),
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

const getUserById = async (id: string) => {
  const user = await findUserById(id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return user;
};

const toggleBanUser = async (
  adminId: string,
  targetUserId: string,
  explicitIsBanned?: boolean
) => {
  if (adminId === targetUserId) {
    throw new ApiError(400, "Admins cannot ban their own account");
  }

  const existing = await findUserById(targetUserId);
  if (!existing) {
    throw new ApiError(404, "User not found");
  }

  if (existing.role === "admin") {
    throw new ApiError(403, "Cannot ban an admin account");
  }

  const nextBanned =
    explicitIsBanned !== undefined ? explicitIsBanned : !existing.isBanned;

  const updated = await getUsersCollection().findOneAndUpdate(
    buildIdOrConditions(targetUserId),
    {
      $set: {
        isBanned: nextBanned,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after", projection: SAFE_USER_PROJECTION }
  );

  return updated;
};

const promoteUserToSeller = async (targetUserId: string) => {
  const existing = await findUserById(targetUserId);
  if (!existing) {
    throw new ApiError(404, "User not found");
  }

  if (existing.role === "admin") {
    throw new ApiError(400, "Cannot change the role of an admin account");
  }

  const updated = await getUsersCollection().findOneAndUpdate(
    buildIdOrConditions(targetUserId),
    {
      $set: {
        role: "seller",
        sellerStatus: "approved",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after", projection: SAFE_USER_PROJECTION }
  );

  return updated;
};

export const usersService = {
  getMyProfile,
  updateMyProfile,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  listUsers,
  getUserById,
  toggleBanUser,
  promoteUserToSeller,
};
