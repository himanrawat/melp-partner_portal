import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "melp:isPublic";

/** Opts a controller or route out of the session guard (health checks, for example). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
