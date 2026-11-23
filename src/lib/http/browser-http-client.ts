import { createHttpClient } from "./http";

/** The one HTTP client browser code uses to call the app's own `/api/...` routes. */
export const browserHttpClient = createHttpClient();
