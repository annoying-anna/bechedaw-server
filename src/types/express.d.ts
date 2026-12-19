import type { IAuthUser } from "../modules/users/users.interface";

declare global {
  namespace Express {
    interface Request {
      user?: IAuthUser;
    }
  }
}

export {};
