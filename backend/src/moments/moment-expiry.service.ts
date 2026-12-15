import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { MomentsService } from "./moments.service";
@Injectable()
export class MomentExpiryService {
  private readonly logger = new Logger(MomentExpiryService.name);
  constructor(private readonly moments: MomentsService) {}
  @Cron(CronExpression.EVERY_10_MINUTES)
  async removeExpired() {
    try {
      const count = await this.moments.expireBatch();
      if (count) this.logger.log(`Removed ${count} expired Moment objects.`);
    } catch {
      this.logger.error("Moment expiry cleanup failed; cleanup will retry.");
    }
  }
}
