import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHmac } from "node:crypto";

export type Purpose = "reset" | "email" | "phone" | "delete";
const actions = {
  reset: "reset your password",
  email: "verify your email",
  phone: "verify your phone",
  delete: "permanently delete your account",
};

@Injectable()
export class CodeDelivery {
  ready(purpose: Purpose) {
    const e = process.env;
    const channel =
      purpose === "phone"
        ? e.AUTH_SMS_ENABLED === "true" &&
          /^AC[a-f0-9]{32}$/i.test(e.TWILIO_ACCOUNT_SID ?? "") &&
          e.TWILIO_AUTH_TOKEN &&
          e.TWILIO_FROM
        : e.AUTH_EMAIL_ENABLED === "true" && e.RESEND_API_KEY && e.AUTH_EMAIL_FROM;
    return !!channel && (e.ACCOUNT_CODE_SECRET?.length ?? 0) >= 32;
  }

  digest(...parts: string[]) {
    const key = process.env.ACCOUNT_CODE_SECRET;
    if (!key || key.length < 32)
      throw new ServiceUnavailableException("Verification is not configured.");
    return createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");
  }

  async send(purpose: Purpose, to: string, code: string) {
    if (!this.ready(purpose)) throw new ServiceUnavailableException("Verification is unavailable.");
    const e = process.env;
    const text =
      "Your Flattik code to " +
      actions[purpose] +
      " is " +
      code +
      ". It expires in 10 minutes. Never share this code. If you didn't request it, ignore this message.";
    const sms = purpose === "phone";
    const url = sms
      ? "https://api.twilio.com/2010-04-01/Accounts/" + e.TWILIO_ACCOUNT_SID + "/Messages.json"
      : "https://api.resend.com/emails";
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: sms
        ? {
            Authorization:
              "Basic " +
              Buffer.from(e.TWILIO_ACCOUNT_SID + ":" + e.TWILIO_AUTH_TOKEN).toString("base64"),
            "Content-Type": "application/x-www-form-urlencoded",
          }
        : { Authorization: "Bearer " + e.RESEND_API_KEY, "Content-Type": "application/json" },
      body: sms
        ? new URLSearchParams({ From: e.TWILIO_FROM!, To: to, Body: text })
        : JSON.stringify({
            from: e.AUTH_EMAIL_FROM,
            to: [to],
            subject: "Flattik: " + actions[purpose],
            text,
          }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new ServiceUnavailableException("Delivery failed.");
  }
}
