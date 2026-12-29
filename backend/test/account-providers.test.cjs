require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const { OAuthService } = require("../dist/auth/oauth.service");
const { CodeDelivery } = require("../dist/auth/code-delivery");

// Node runs each test file in its own process. Only synthetic provider settings are used.
Object.assign(process.env, {
  OAUTH_API_BASE_URL: "https://api.example.test",
  WEB_OAUTH_SUCCESS_URL: "https://web.example.test/dashboard",
  WEB_OAUTH_FAILURE_URL: "https://web.example.test/login?error=oauth_failed",
  MOBILE_OAUTH_CALLBACK_URL: "flatmate://auth/callback",
  GOOGLE_CLIENT_ID: "google-test",
  GOOGLE_CLIENT_SECRET: "google-private",
  FACEBOOK_APP_ID: "facebook-test",
  FACEBOOK_APP_SECRET: "facebook-private",
  APPLE_SERVICE_ID: "apple-test",
  APPLE_TEAM_ID: "test-team",
  APPLE_KEY_ID: "test-key",
  APPLE_PRIVATE_KEY: "apple-private",
});

function setup() {
  let row;
  const oAuthTransaction = {
    create: async ({ data }) => {
      row = { id: "transaction", ...data };
    },
    findUnique: async ({ where }) =>
      Object.entries(where).every(([k, v]) => row[k] === v) ? row : null,
    updateMany: async ({ data }) => {
      Object.assign(row, data);
      return { count: 1 };
    },
  };
  const api = new OAuthService(
    { oAuthTransaction },
    {
      resolveOAuthUser: async () => ({ id: "member" }),
      createSession: async () => "private-session",
    },
    { consume: async () => {} },
  );
  // Stop at the provider exchange boundary. No request leaves the test.
  api.exchangeAndVerify = async () => ({
    providerUserId: "member",
    emailVerified: true,
    email: "test@example.test",
  });
  return { api, getRow: () => row };
}

for (const provider of ["google", "facebook", "apple"]) {
  for (const platform of ["web", "mobile"])
    test(provider + " " + platform + " uses a bound one-time callback", async () => {
      const { api, getRow } = setup();
      assert.ok(api.available(platform).includes(provider));
      const verifier = randomBytes(32).toString("hex");
      const challenge = createHash("sha256").update(verifier).digest("hex");
      const start = await api.start(provider, platform, "loopback", challenge);
      const url = new URL(start.authorizationUrl);
      assert.equal(
        url.searchParams.get("redirect_uri"),
        "https://api.example.test/auth/oauth/" + provider + "/callback",
      );
      assert.equal(url.searchParams.has("code_challenge"), provider === "google");
      assert.doesNotMatch(start.authorizationUrl, /-private/);
      if (provider === "apple") assert.equal(url.searchParams.get("response_mode"), "form_post");
      const query = { state: url.searchParams.get("state"), code: "provider-code" };
      const cookie = start.verifierCookie.name + "=" + start.verifierCookie.value;
      const result = await api.callback(provider, query, cookie, "loopback");
      assert.doesNotMatch(result.redirectUrl, /private-session/);
      if (platform === "web") {
        assert.equal(result.redirectUrl, process.env.WEB_OAUTH_SUCCESS_URL);
        assert.equal(result.token, "private-session");
      } else {
        const handoff = new URL(result.redirectUrl).searchParams.get("handoff");
        assert.ok(handoff);
        getRow().user = { id: "member", email: "test@example.test", status: "ACTIVE" };
        const login = await api.completeMobile({ handoff, verifier }, "loopback");
        assert.equal(login.token, "private-session");
        await assert.rejects(api.completeMobile({ handoff, verifier }, "loopback"));
      }
      await assert.rejects(api.callback(provider, query, cookie, "loopback"));
    });
  test(provider + " callback rejects missing browser proof", async () => {
    const { api } = setup();
    const start = await api.start(provider, "web", "loopback");
    const result = await api.callback(
      provider,
      { state: new URL(start.authorizationUrl).searchParams.get("state"), code: "test" },
      undefined,
      "loopback",
    );
    assert.equal(result.token, undefined);
    assert.equal(result.redirectUrl, process.env.WEB_OAUTH_FAILURE_URL);
  });
}
test("unconfigured sign-in buttons are not advertised", () => {
  const prev = process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_CLIENT_SECRET;
  try {
    assert.ok(!setup().api.available("web").includes("google"));
  } finally {
    process.env.GOOGLE_CLIENT_SECRET = prev;
  }
});
test("delivery requires explicit enablement and never puts codes in URLs", async (t) => {
  const delivery = new CodeDelivery();
  Object.assign(process.env, {
    AUTH_EMAIL_ENABLED: "false",
    AUTH_SMS_ENABLED: "false",
    ACCOUNT_CODE_SECRET: randomBytes(32).toString("hex"),
    RESEND_API_KEY: "test",
    AUTH_EMAIL_FROM: "team@example.test",
    TWILIO_ACCOUNT_SID: "AC" + "0".repeat(32),
    TWILIO_AUTH_TOKEN: "test",
    TWILIO_FROM: "+14155550111",
  });
  const calls = [];
  t.mock.method(global, "fetch", async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: 202 });
  });
  await assert.rejects(delivery.send("reset", "test@example.test", "12345678"));
  await assert.rejects(delivery.send("phone", "+14155550100", "12345678"));
  assert.equal(calls.length, 0);
  process.env.AUTH_EMAIL_ENABLED = "true";
  process.env.AUTH_SMS_ENABLED = "true";
  for (const purpose of ["reset", "email", "delete", "phone"]) {
    await delivery.send(
      purpose,
      purpose === "phone" ? "+14155550100" : "test@example.test",
      "12345678",
    );
    const { url, init } = calls.at(-1);
    assert.equal(new URL(url).hostname, purpose === "phone" ? "api.twilio.com" : "api.resend.com");
    assert.ok(!url.includes("12345678"));
    assert.ok(String(init.body).includes("12345678"));
    assert.equal(init.redirect, "error");
  }
});
