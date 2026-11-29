import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import type { PublicDomain, PublicReceipt, PublicSubmission, PublicSubmissionInput } from "@shared/ouvidoriaPublic";
import type { PublicRepository } from "./publicRepository";
import { createPublicRouter } from "./publicHttp";
import type { ManifestationOpenedNotice, ManifestationStaffOpenedNotice } from "./notifications";

const receipt = (domain: PublicDomain, index: number): PublicReceipt => ({
  protocol: `${domain === "ESIC" ? "SIC" : "OUV"}-2026-${String(index).padStart(6, "A")}`,
  openedAt: "2026-10-04T15:30:00.000Z",
  typeLabel: "Denúncia",
  unitName: "Secretaria Legislativa",
  legalDueAt: "2026-11-03T15:30:00.000Z",
  currentDueAt: "2026-11-03T15:30:00.000Z",
  statusLabel: "Recebida",
});

function submission(domain: PublicDomain, identified: boolean): PublicSubmissionInput {
  return {
    domain,
    typeId: "9e9117f8-ecf1-4f53-8e0d-1cc88457d94d",
    unitId: "d6b57ebd-466c-49dd-8dbd-47fa85730691",
    subjectId: "ca8393d9-d30a-4ee9-aad2-164ba7df8279",
    categoryId: null,
    identificationMode: identified ? "IDENTIFIED" : "ANONYMOUS",
    ...(identified ? {
      identity: {
        name: "Pessoa cidadã",
        email: "cidada@example.org",
        emailConfirmation: "cidada@example.org",
      },
    } : {}),
    privacyAcknowledged: true,
    description: "Solicito providências sobre a situação apresentada.",
    priorityEligibility: { age60Plus: false, hasDisability: false },
  };
}

function testServer(
  onOpened: (notice: ManifestationOpenedNotice) => Promise<boolean>,
  onStaffOpened: (notice: ManifestationStaffOpenedNotice) => Promise<boolean> = async () => true,
) {
  let registrations = 0;
  const repository = {
    takeLimit: async () => true,
    register: async (data: PublicSubmission) => {
      registrations += 1;
      return receipt(data.domain, registrations);
    },
  } as unknown as PublicRepository;
  const app = express();
  app.use(express.json());
  app.use("/api/public", createPublicRouter(repository, "test-rate-secret", undefined, onOpened, onStaffOpened));
  const server = app.listen(0);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind a port");
  return { server, baseUrl: `http://127.0.0.1:${address.port}/api/public`, get registrations() { return registrations; } };
}

test("both services notify staff on every opening and confirm identified submissions to citizens", async (t) => {
  const citizenNotices: ManifestationOpenedNotice[] = [];
  const staffNotices: ManifestationStaffOpenedNotice[] = [];
  const { server, baseUrl } = testServer(async (notice) => {
    citizenNotices.push(notice);
    return true;
  }, async (notice) => {
    staffNotices.push(notice);
    return true;
  });
  t.after(() => server.close());

  for (const domain of ["OUVIDORIA", "ESIC"] as const) {
    const response = await fetch(`${baseUrl}/manifestations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(submission(domain, true)),
    });
    assert.equal(response.status, 201);
  }
  const anonymous = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(submission("OUVIDORIA", false)),
  });
  assert.equal(anonymous.status, 201);
  assert.deepEqual(citizenNotices.map(({ domain }) => domain), ["OUVIDORIA", "ESIC"]);
  assert.ok(citizenNotices.every(({ to }) => to === "cidada@example.org"));
  assert.deepEqual(staffNotices.map(({ domain }) => domain), ["OUVIDORIA", "ESIC", "OUVIDORIA"]);
});

test("a failed confirmation email does not undo a successfully registered manifestation", async (t) => {
  const { server, baseUrl } = testServer(async () => { throw new Error("Resend unavailable"); });
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(submission("OUVIDORIA", true)),
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json() as PublicReceipt).protocol.startsWith("OUV-"), true);
});

test("a failed staff notification does not undo a successfully registered manifestation", async (t) => {
  const { server, baseUrl } = testServer(async () => true, async () => {
    throw new Error("Resend unavailable");
  });
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(submission("OUVIDORIA", false)),
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json() as PublicReceipt).protocol.startsWith("OUV-"), true);
});