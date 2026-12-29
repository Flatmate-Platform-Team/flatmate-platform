import { Injectable } from "@nestjs/common";
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { AuthService } from "../auth/auth.service";

function originAllowed(origin?: string) {
  if (!origin) return true;
  const configured = (
    process.env.CORS_ORIGIN ?? "http://localhost:3000,http://localhost:8081,http://localhost:19006"
  )
    .split(",")
    .map((item) => item.trim());
  if (configured.includes(origin)) return true;
  return (
    process.env.NODE_ENV !== "production" &&
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?$/.test(
      origin,
    )
  );
}

@Injectable()
@WebSocketGateway({
  namespace: "/moments",
  cors: { origin: (origin, callback) => callback(null, originAllowed(origin)), credentials: true },
})
export class MomentsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() private server!: Server;
  constructor(private readonly auth: AuthService) {}
  async handleConnection(client: Socket) {
    try {
      const user = await this.auth.getUserFromToken(
        typeof client.handshake.auth?.token === "string" ? client.handshake.auth.token : undefined,
      );
      client.data.userId = user.id;
      await client.join(`user:${user.id}`);
    } catch {
      client.disconnect(true);
    }
  }
  handleDisconnect(client: Socket) {
    delete client.data.userId;
  }
  disconnectAccount(id: string) {
    this.server?.in(`user:${id}`).disconnectSockets(true);
  }
  notifyUser(id: string, item: unknown) {
    this.server?.to(`user:${id}`).emit("notification", item);
  }
}
