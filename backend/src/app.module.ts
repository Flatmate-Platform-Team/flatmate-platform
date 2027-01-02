import { ListingRequestsController } from "./listings/listing-requests.controller";
import { ProfilePhotoController, PhotoGuard } from "./profiles/profile-photo.controller";
import { LocalMediaController } from "./moments/local-media";
import { Operations, OperationsController } from "./operations";
import { AccountController } from "./auth/account.controller";
import { AccountRemoval } from "./auth/account-removal";
import { CodeDelivery } from "./auth/code-delivery";
import { DeviceAlerts, DeviceController } from "./moments/device-alerts";
import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { HealthController } from "./health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { AuthRateLimitService } from "./auth/auth-rate-limit.service";
import { OAuthService } from "./auth/oauth.service";
import { ProfilesController } from "./profiles/profiles.controller";
import { ListingsController } from "./listings/listings.controller";
import { ListingStorage } from "./listings/listing-storage";
import { ListingMediaController } from "./listings/listing-media.controller";
import { DiscoveryController, MatchesController } from "./discovery/discovery.controller";
import { SafetyController } from "./admin/safety.controller";
import { AdminController } from "./admin/admin.controller";
import { ScheduleModule } from "@nestjs/schedule";
import {
  MomentsController,
  NotificationsController,
  UserBlocksController,
} from "./moments/moments.controller";
import { FriendsController } from "./moments/friends.controller";
import { HouseholdsController } from "./moments/households.controller";
import { MomentsService } from "./moments/moments.service";
import { MomentsStorageService } from "./moments/moments-storage.service";
import { MomentsGateway } from "./moments/moments.gateway";
import { MomentExpiryService } from "./moments/moment-expiry.service";
import { MomentUploadGuard } from "./moments/moment-upload.guard";
import { MessagesController } from "./messages/messages.controller";
import { HouseholdFeaturesController } from "./moments/household-features.controller";

@Module({
  imports: [PrismaModule, ScheduleModule.forRoot()],
  controllers: [
    LocalMediaController,
    OperationsController,
    DeviceController,
    AppController,
    HealthController,
    AccountController,
    AuthController,
    ProfilesController,
    ProfilePhotoController,
    ListingsController,
    ListingRequestsController,
    ListingMediaController,
    DiscoveryController,
    MatchesController,
    AdminController,
    SafetyController,
    MomentsController,
    NotificationsController,
    UserBlocksController,
    FriendsController,
    HouseholdsController,
    HouseholdFeaturesController,
    MessagesController,
  ],
  providers: [
    PhotoGuard,
    Operations,
    DeviceAlerts,
    ListingStorage,
    AccountRemoval,
    CodeDelivery,
    AuthService,
    AuthRateLimitService,
    OAuthService,
    MomentsService,
    MomentsStorageService,
    MomentsGateway,
    MomentExpiryService,
    MomentUploadGuard,
  ],
})
export class AppModule {}
