import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { uploadBufferToCloudinary } from "../../lib/cloudinary";
import { verifyAuth } from "../../middlewares";
import { ApiError, catchAsync, sendResponse } from "../../utils";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          "Unsupported file type. Allowed: PNG, JPEG, WEBP, or PDF."
        )
      );
    }
    cb(null, true);
  },
});

const handleMulterUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new ApiError(400, "File size must not exceed 5MB"));
      }
      return next(new ApiError(400, err.message));
    }
    if (err) {
      return next(err);
    }
    next();
  });
};

const uploadFile = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new ApiError(400, "Please attach a file using the 'file' form field");
  }

  const url = await uploadBufferToCloudinary(
    req.file.buffer,
    req.file.mimetype,
    "bechedaw"
  );

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "File uploaded successfully",
    data: { url },
  });
});

const router = Router();
router.post("/", verifyAuth, handleMulterUpload, uploadFile);

export const uploadsRoutes = router;
