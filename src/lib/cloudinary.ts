import { v2 as cloudinary } from "cloudinary";
import { env } from "../config";
import { ApiError } from "../utils";

let configured = false;

export const getCloudinary = () => {
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    throw new ApiError(
      503,
      "File upload service is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
    );
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }

  return cloudinary;
};

export const uploadBufferToCloudinary = (
  buffer: Buffer,
  mimetype: string,
  folder = "bechedaw"
): Promise<string> => {
  const client = getCloudinary();
  const resourceType = mimetype === "application/pdf" ? "raw" : "image";

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          return reject(
            new ApiError(502, error?.message || "Failed to upload file to Cloudinary")
          );
        }
        resolve(result.secure_url);
      }
    );

    stream.end(buffer);
  });
};
