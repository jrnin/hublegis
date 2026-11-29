import assert from "node:assert/strict";
import test from "node:test";

import {
  isReplitAuthEmailAllowed,
  resolveProvisionedReplitUser,
} from "./replitAuthIdentity";

const activeVerifiedUser = {
  id: "local-user-1",
  email: "councilor@example.org",
  emailVerified: true,
  isActive: true,
  role: "councilor",
  name: "Local User",
};

const developmentOptions = {
  isDevelopment: true,
  developmentAllowedEmail: activeVerifiedUser.email,
};

test("rejects an OIDC identity without a subject or verified email claim", async () => {
  let lookupCount = 0;
  const findByEmail = async () => {
    lookupCount += 1;
    return activeVerifiedUser;
  };

  assert.equal(
    await resolveProvisionedReplitUser(
      { email: activeVerifiedUser.email, email_verified: true },
      findByEmail,
      developmentOptions,
    ),
    null,
  );
  assert.equal(
    await resolveProvisionedReplitUser(
      { sub: "replit-subject", email: activeVerifiedUser.email },
      findByEmail,
      developmentOptions,
    ),
    null,
  );
  assert.equal(lookupCount, 0);
});

test("rejects identities without a pre-provisioned local account", async () => {
  const user = await resolveProvisionedReplitUser(
    {
      sub: "replit-subject",
      email: activeVerifiedUser.email,
      email_verified: true,
    },
    async () => undefined,
    developmentOptions,
  );

  assert.equal(user, null);
});

test("rejects inactive or unverified local accounts", async () => {
  const claims = {
    sub: "replit-subject",
    email: activeVerifiedUser.email,
    email_verified: true,
  };

  assert.equal(
    await resolveProvisionedReplitUser(claims, async () => ({
      ...activeVerifiedUser,
      isActive: false,
    }), developmentOptions),
    null,
  );
  assert.equal(
    await resolveProvisionedReplitUser(claims, async () => ({
      ...activeVerifiedUser,
      emailVerified: false,
    }), developmentOptions),
    null,
  );
});

test("accepts a verified Replit identity only with its active local role", async () => {
  const user = await resolveProvisionedReplitUser(
    {
      sub: "replit-subject",
      email: activeVerifiedUser.email,
      email_verified: true,
    },
    async () => activeVerifiedUser,
    developmentOptions,
  );

  assert.equal(user?.id, activeVerifiedUser.id);
  assert.equal(user?.role, "councilor");
});

test("Development OIDC is blocked unless the exact approved email is allowlisted", () => {
  assert.equal(isReplitAuthEmailAllowed(activeVerifiedUser.email, true), false);
  assert.equal(
    isReplitAuthEmailAllowed(activeVerifiedUser.email, true, "other@example.org"),
    false,
  );
  assert.equal(
    isReplitAuthEmailAllowed(
      activeVerifiedUser.email,
      true,
      "COUNCILOR@example.org",
    ),
    true,
  );
  assert.equal(isReplitAuthEmailAllowed(activeVerifiedUser.email, false), true);
});
