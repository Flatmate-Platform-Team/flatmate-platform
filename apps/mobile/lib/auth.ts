import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { io, type Socket } from "socket.io-client";

const SESSION_KEY = "flatmate-platform.mobile-session";

export type MobileUser = {
  id: string;
  email: string;
  displayName: string;
};

type AuthResponse = {
  user: MobileUser;
  token: string;
};

type RegisterResponse = { message: string };

type UserResponse = {
  user: MobileUser;
};

type ErrorResponse = {
  message?: unknown;
};

export class MobileApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "MobileApiError";
  }
}

function apiBaseUrl() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured) {
    throw new MobileApiError(
      "Set EXPO_PUBLIC_API_URL before starting Expo. See the mobile sign-in section in README.md.",
    );
  }
  const url = configured.replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) {
    throw new MobileApiError("EXPO_PUBLIC_API_URL must start with http:// or https://.");
  }
  return url;
}

export function momentMediaUrl(url: string) {
  return url.startsWith("/moment-media/") ? apiBaseUrl() + url : url;
}

function responseMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") return fallback;
  const message = (payload as ErrorResponse).message;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.filter((part) => typeof part === "string").join(" ");
  return fallback;
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const baseUrl = apiBaseUrl();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !(typeof FormData !== "undefined" && init.body instanceof FormData))
    headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;

  let response: Response;
  try {
    response = await fetch(baseUrl + path, { ...init, headers });
  } catch {
    throw new MobileApiError(
      "Cannot reach the flattik API at " +
        baseUrl +
        ". Confirm the API is running and that your phone and computer can reach this address.",
    );
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = responseMessage(
      payload,
      `The flattik API returned HTTP ${response.status} for ${path}. Check the API terminal for the matching error.`,
    );
    throw new MobileApiError(message, response.status);
  }
  return payload as T;
}

export async function mobileApiUpload<T>(path: string, body: FormData): Promise<T> {
  return mobileApiRequest<T>(path, { method: "POST", body });
}

export async function connectNotifications(): Promise<Socket> {
  const token = await SecureStore.getItemAsync(SESSION_KEY);
  if (!token) throw new MobileApiError("Please sign in to receive notifications.", 401);
  return io(`${apiBaseUrl()}/moments`, {
    auth: { token },
    transports: ["websocket"],
    reconnection: true,
    timeout: 10_000,
  });
}

export async function mobileApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return withSession((token) => request<T>(path, init, token));
}

async function withSession<T>(send: (token: string) => Promise<T>): Promise<T> {
  let token: string | null;
  try {
    token = await SecureStore.getItemAsync(SESSION_KEY);
  } catch {
    throw new MobileApiError(
      "Could not read the secure sign-in on this device. Please sign in again.",
    );
  }
  if (!token) throw new MobileApiError("Please sign in to continue.", 401);

  try {
    return await send(token);
  } catch (error) {
    if (error instanceof MobileApiError && error.status === 401) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
    }
    throw error;
  }
}

export function uploadAvatar(uri: string, mimeType: string) {
  return withSession(async (token) => {
    const { File, UploadType } = await import("expo-file-system");
    const file = new File(uri);
    if (!file.exists || !file.size) throw new MobileApiError("Please select this photo again.");
    if (file.size > 6291456) throw new MobileApiError("Choose a photo smaller than 6 MB.");
    const response = await file.upload(apiBaseUrl() + "/profiles/me/photo", {
      httpMethod: "PUT",
      uploadType: UploadType.MULTIPART,
      fieldName: "photo",
      mimeType,
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    });
    const data = JSON.parse(response.body);
    if (response.status >= 400 || !data?.avatarUrl)
      throw new MobileApiError(data?.message || "Couldn’t upload this picture.", response.status);
    return data.avatarUrl as string;
  });
}
export async function uploadMoment(uri: string, mime: string, parameters: Record<string, string>) {
  const base = apiBaseUrl();
  return withSession(async (token) => {
    const { File, UploadType } = await import("expo-file-system");
    const file = new File(uri);
    if (!file.exists || !file.size)
      throw new MobileApiError("This file is unavailable. Choose it again or retake the photo.");
    const video = mime.startsWith("video/");
    if (file.size > (video ? 50 : 10) * 1048576)
      throw new MobileApiError(
        video ? "Videos must be 50 MB or smaller." : "Photos must be 10 MB or smaller.",
      );
    let result;
    try {
      result = await file.upload(base + "/moments", {
        httpMethod: "POST",
        uploadType: UploadType.MULTIPART,
        fieldName: "media",
        mimeType: mime,
        parameters,
        headers: { Accept: "application/json", Authorization: "Bearer " + token },
      });
    } catch {
      // Do not retry automatically. The first upload may already have been saved.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const health = await fetch(base + "/health/ready", { signal: controller.signal });
        if (!health.ok)
          throw new MobileApiError(
            "The API is online but not ready. Check your Moments before retrying.",
          );
      } catch (error) {
        if (error instanceof MobileApiError) throw error;
        throw new MobileApiError(
          "Your phone cannot reach " +
            base +
            ". Check the hotspot and Local Network access for Expo Go.",
        );
      } finally {
        clearTimeout(timeout);
      }
      throw new MobileApiError(
        "The API is reachable, but the file transfer was interrupted. Check your Moments before retrying.",
      );
    }
    let payload;
    try {
      payload = JSON.parse(result.body);
    } catch {
      payload = null;
    }
    if (result.status < 200 || result.status >= 300)
      throw new MobileApiError(
        responseMessage(payload, "Moment upload failed (HTTP " + result.status + ")."),
        result.status,
      );
    if (typeof payload?.moment?.id !== "string")
      throw new MobileApiError(
        "Upload could not be confirmed. Check your Moments before retrying.",
      );
    return payload.moment.id as string;
  });
}

export async function signIn(email: string, password: string) {
  const result = await request<AuthResponse>("/auth/mobile/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password }),
  });

  try {
    await SecureStore.setItemAsync(SESSION_KEY, result.token);
  } catch {
    await request("/auth/mobile/logout", { method: "POST" }, result.token).catch(() => undefined);
    throw new MobileApiError(
      "Sign-in succeeded, but the device could not save the session securely. Please try again.",
    );
  }

  return result.user;
}

export async function registerMobile(displayName: string, email: string, password: string) {
  return request<RegisterResponse>("/auth/mobile/register", {
    method: "POST",
    body: JSON.stringify({ displayName: displayName.trim(), email: email.trim(), password }),
  });
}

export function mobileOAuthStartUrl(
  provider: "google" | "facebook" | "apple",
  handoffChallenge: string,
) {
  const query = new URLSearchParams({ platform: "mobile", handoff_challenge: handoffChallenge });
  return `${apiBaseUrl()}/auth/oauth/${provider}/start?${query.toString()}`;
}

export const mobileOAuthRedirectUrl = "flatmate://auth/callback";

export async function completeMobileOAuth(handoff: string, verifier: string) {
  const result = await request<AuthResponse>("/auth/oauth/mobile/complete", {
    method: "POST",
    body: JSON.stringify({ handoff, verifier }),
  });

  try {
    await SecureStore.setItemAsync(SESSION_KEY, result.token);
  } catch {
    await request("/auth/mobile/logout", { method: "POST" }, result.token).catch(() => undefined);
    throw new MobileApiError(
      "Sign-in succeeded, but the device could not save the session securely. Please try again.",
    );
  }

  return result.user;
}

export async function getSignedInUser() {
  const token = await SecureStore.getItemAsync(SESSION_KEY);
  if (!token) return null;

  try {
    const result = await mobileApiRequest<UserResponse>("/auth/mobile/me", { method: "GET" });
    return result.user;
  } catch (error) {
    if (error instanceof MobileApiError && error.status === 401) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
      return null;
    }
    throw error;
  }
}

export async function signOut() {
  let token: string | null = null;
  try {
    token = await SecureStore.getItemAsync(SESSION_KEY);
  } catch {
    // Clear the local item below even if the secure store cannot be read.
  }

  try {
    if (token) await request("/auth/mobile/logout", { method: "POST" }, token);
  } catch {
    // Local sign-out still completes if the API is offline.
  } finally {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  }
}

export function accountAction(confirm: boolean, body: Record<string, string>) {
  const path = "/auth/account/" + (confirm ? "confirm" : "request");
  const init = { method: "POST", body: JSON.stringify(body) };
  return body.purpose === "reset"
    ? request<{ message?: string }>(path, init)
    : mobileApiRequest<{ message?: string }>(path, init);
}
export function availableProviders() {
  return request<{ providers: string[] }>("/auth/providers?platform=mobile");
}

let reportedAt = 0;
export function reportRender() {
  if (Date.now() - reportedAt < 30000) return;
  reportedAt = Date.now();
  try {
    void fetch(apiBaseUrl() + "/diagnostics/render", {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind:
          Platform.OS === "ios"
            ? "ios-render"
            : Platform.OS === "android"
              ? "android-render"
              : "expo-render",
      }),
    }).catch(() => undefined);
  } catch {
    /* Recovery must also work without an API address. */
  }
}

export async function uploadRoomPhoto(uri: string, width: number, height: number) {
  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  const { File, UploadType } = await import("expo-file-system");
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1600)
    ctx.resize(width > height ? { width: 1600 } : { height: 1600 });
  const image = await ctx.renderAsync();
  const output = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.84 });
  image.release();
  ctx.release();
  const file = new File(output.uri);
  try {
    return await withSession(async (token) => {
      const response = await file.upload(apiBaseUrl() + "/listing-media", {
        httpMethod: "POST",
        uploadType: UploadType.MULTIPART,
        fieldName: "photo",
        mimeType: "image/jpeg",
        headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      });
      let data;
      try {
        data = JSON.parse(response.body);
      } catch {
        throw new MobileApiError(
          "The upload server returned HTTP " + response.status + ".",
          response.status,
        );
      }
      if (response.status >= 400 || !data?.url)
        throw new MobileApiError(data?.message || "Could not upload this photo.", response.status);
      return data.url as string;
    });
  } finally {
    // Delete only our temporary JPEG, never the original library asset.
    if (output.uri !== uri && file.exists) {
      try {
        file.delete();
      } catch {
        /* The cache is OS-managed. */
      }
    }
  }
}
