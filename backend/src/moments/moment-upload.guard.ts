import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
@Injectable()
export class MomentUploadGuard implements CanActivate {
  private readonly attempts = new Map<string, number[]>();
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const now = Date.now();
    const recent = (this.attempts.get(user.id) ?? []).filter((t) => t > now - 3_600_000);
    if (recent.length >= 20)
      throw new HttpException(
        "You have shared a lot of Moments recently. Please try again later.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    recent.push(now);
    this.attempts.set(user.id, recent);
    return true;
  }
}
