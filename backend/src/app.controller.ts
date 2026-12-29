import { Controller, Get } from "@nestjs/common";

@Controller()
export class AppController {
  @Get()
  status() {
    return {
      name: "flattik API",
      status: "ok",
    };
  }
}
