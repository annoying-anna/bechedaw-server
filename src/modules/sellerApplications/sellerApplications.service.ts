import { type Filter } from "mongodb";
import {
  getSellerApplicationsCollection,
  getUsersCollection,
} from "../../config";
import { ApiError, buildIdOrConditions, toObjectId } from "../../utils";
import { notificationsService } from "../notifications/notifications.service";
import type {
  ISellerApplication,
  SellerApplicationStatus,
} from "./sellerApplications.interface";

const submitApplication = async (
  userId: string,
  payload: {
    businessName: string;
    businessDescription: string;
    nidOrDocument: string;
  }
) => {
  const applications = getSellerApplicationsCollection();

  const existingPending = await applications.findOne({
    userId,
    status: "pending",
  });

  if (existingPending) {
    throw new ApiError(
      409,
      "You already have a pending seller application under review"
    );
  }

  const doc: ISellerApplication = {
    userId,
    businessName: payload.businessName,
    businessDescription: payload.businessDescription,
    nidOrDocument: payload.nidOrDocument,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };

  const result = await applications.insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

const getMyApplications = async (userId: string) => {
  const applications = getSellerApplicationsCollection();
  return applications.find({ userId }).sort({ createdAt: -1 }).toArray();
};

const listApplications = async (status?: SellerApplicationStatus) => {
  const applications = getSellerApplicationsCollection();
  const filter: Filter<ISellerApplication> = {};
  if (status) {
    filter.status = status;
  }
  return applications.find(filter).sort({ createdAt: -1 }).toArray();
};

const reviewApplication = async (
  applicationId: string,
  adminId: string,
  decision: "approved" | "rejected"
) => {
  const applications = getSellerApplicationsCollection();
  const users = getUsersCollection();
  const objectId = toObjectId(applicationId, "seller application ID");

  const application = await applications.findOne({ _id: objectId });
  if (!application) {
    throw new ApiError(404, "Seller application not found");
  }

  if (application.status !== "pending") {
    throw new ApiError(
      400,
      `This application has already been ${application.status}`
    );
  }

  const reviewedAt = new Date();
  const updatedApplication = await applications.findOneAndUpdate(
    { _id: objectId },
    {
      $set: {
        status: decision,
        reviewedBy: adminId,
        reviewedAt,
      },
    },
    { returnDocument: "after" }
  );

  const applicantId = String(application.userId);
  const applicant = await users.findOne(buildIdOrConditions(applicantId));

  if (applicant) {
    if (decision === "approved") {
      await users.updateOne(buildIdOrConditions(applicantId), {
        $set: {
          role: "seller",
          sellerStatus: "approved",
          businessName: application.businessName,
          businessDescription: application.businessDescription,
          updatedAt: reviewedAt,
        },
      });
    } else {
      // On rejection: keep role = 'user', or mark sellerStatus = 'rejected' if registered as pending seller
      const updateFields: Record<string, unknown> = {
        updatedAt: reviewedAt,
      };
      if (applicant.role === "seller") {
        updateFields.sellerStatus = "rejected";
      } else {
        updateFields.role = "user";
      }

      await users.updateOne(buildIdOrConditions(applicantId), {
        $set: updateFields,
      });
    }

    await notificationsService.createNotification({
      userId: applicantId,
      type: decision === "approved" ? "seller_approved" : "seller_rejected",
      title:
        decision === "approved"
          ? "Seller Application Approved"
          : "Seller Application Rejected",
      message:
        decision === "approved"
          ? `Congratulations! "${application.businessName}" is now an approved seller account.`
          : `Your seller application for "${application.businessName}" was rejected. You can update your details and reapply.`,
      link:
        decision === "approved"
          ? "/dashboard/seller"
          : "/dashboard/user/become-seller",
    });
  }

  return updatedApplication;
};

export const sellerApplicationsService = {
  submitApplication,
  getMyApplications,
  listApplications,
  reviewApplication,
};
