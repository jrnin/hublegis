import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  accountRegistrationResponse,
  accountRegistrationSuccessMessage,
  deliverRegistrationVerification,
} from "./accountRegistrationResponse";

test("registration success response has the same safe contract in every environment", () => {
  const response = accountRegistrationResponse();
  assert.deepEqual(Object.keys(response).sort(), ["message", "success"]);
  assert.equal(response.success, true);
  assert.equal(response.message, accountRegistrationSuccessMessage);
  assert.doesNotMatch(JSON.stringify(response), /verificationToken|verificationUrl|debug|token=/i);
});

test("mocked verification delivery never exposes token or URL on success or failure", async () => {
  const token = "synthetic-verification-token";
  const url = `https://test.invalid/api/verify-email?token=${token}`;
  let captured: { token: string; url: string } | undefined;
  const success = await deliverRegistrationVerification(async (sentToken, sentUrl) => {
    captured = { token: sentToken, url: sentUrl };
    return true;
  }, token, url);
  assert.deepEqual(captured, { token, url });
  assert.equal(success.delivered, true);
  assert.deepEqual(success.response, accountRegistrationResponse());
  assert.doesNotMatch(JSON.stringify(success.response), /synthetic-verification-token|verify-email|token=/i);

  const failedDelivery = await deliverRegistrationVerification(async () => false, token, url);
  assert.equal(failedDelivery.delivered, false);
  assert.deepEqual(failedDelivery.response, accountRegistrationResponse());
  assert.doesNotMatch(JSON.stringify(failedDelivery.response), /synthetic-verification-token|verify-email|token=/i);
});

test("HTTP route preserves status and email delivery while returning only the safe contract", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const registrationStart = routes.indexOf("app.post('/api/register'");
  const registrationEnd = routes.indexOf("// Login with email", registrationStart);
  assert.ok(registrationStart >= 0 && registrationEnd > registrationStart);
  const route = routes.slice(registrationStart, registrationEnd);
  assert.match(route, /deliverRegistrationVerification\(/);
  assert.match(route, /\(token,\s*url\)\s*=>\s*sendVerificationEmail\(user,\s*token,\s*url\)/);
  assert.match(route, /res\.status\(201\)\.json\(verification\.response\)/);
  assert.doesNotMatch(route, /process\.env\.NODE_ENV|debug\s*:\s*\{|verificationUrl\s*:/);
  assert.doesNotMatch(route, /json\([\s\S]{0,160}(?:verificationToken|verificationUrl|resetToken)/);
  assert.match(route, /res\.status\(400\)\.json/);
  assert.match(route, /res\.status\(500\)\.json/);
  assert.doesNotMatch(route, /json\([\s\S]{0,160}(?:verificationToken|verificationUrl|resetToken)/);
  const clients = readFileSync("client/src/pages/login/EmailVerificationPage.tsx", "utf8");
  assert.doesNotMatch(clients, /\/api\/register/);
});
