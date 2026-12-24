import { ApiError } from "../api/client";

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");