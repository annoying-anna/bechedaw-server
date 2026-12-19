import { Router } from "express";
import { optionalAuth } from "../../middlewares";
import { aiController } from "./ai.controller";

const router = Router();

router.post("/assistant", optionalAuth, aiController.chatWithAssistant);

export const aiRoutes = router;
