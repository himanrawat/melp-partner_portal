import { Controller, Get } from "@nestjs/common";
import { OPENAPI_DOCUMENT } from "@melp/contracts";
import { Public } from "../auth/public.decorator.js";

/** The versioned project API contract for clients outside this monorepo. */
@Public()
@Controller("openapi.json")
export class OpenApiController {
  @Get()
  document() {
    return OPENAPI_DOCUMENT;
  }
}
