import assert from "node:assert/strict";
import test from "node:test";
import type { PublicConfig, PublicType } from "@shared/ouvidoriaPublic";
import { domainRegistrationAvailability } from "./types";

const type = (domain: PublicType["domain"], registrationAvailable: boolean): PublicType => ({
  id: `${domain}-${registrationAvailable}`,
  domain,
  code: "TYPE",
  label: "Tipo de teste",
  allowsAnonymous: false,
  requiresIdentity: true,
  registrationAvailable,
});

const config = (...types: PublicType[]): PublicConfig => ({
  types,
  units: [],
  privacyPolicyUrls: { OUVIDORIA: null, ESIC: null },
  attachments: { enabled: false, enabledDomains: [], maximumFiles: 5, maximumFileBytes: 5 * 1024 * 1024, maximumTotalBytes: 10 * 1024 * 1024, allowedMimeTypes: [] },
});

test("keeps availability unknown until official public configuration loads", () => {
  assert.equal(domainRegistrationAvailability(null, "OUVIDORIA"), null);
});

test("reports an open service only when one of its official types can register", () => {
  assert.equal(domainRegistrationAvailability(config(type("OUVIDORIA", true)), "OUVIDORIA"), true);
  assert.equal(domainRegistrationAvailability(config(type("OUVIDORIA", false)), "OUVIDORIA"), false);
  assert.equal(domainRegistrationAvailability(config(type("ESIC", true)), "OUVIDORIA"), false);
});