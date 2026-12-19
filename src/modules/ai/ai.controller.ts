import { Request, Response } from "express";
import { catchAsync, sendResponse } from "../../utils";
import { aiService } from "./ai.service";
import { assistantRequestSchema } from "./ai.validation";

const chatWithAssistant = catchAsync(async (req: Request, res: Response) => {
  const { message, history } = assistantRequestSchema.parse(req.body);
  const result = await aiService.askAssistant(message, history);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Bechedaw Assistant responded successfully",
    data: result,
  });
});

export const aiController = {
  chatWithAssistant,
};
