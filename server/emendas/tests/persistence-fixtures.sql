-- Synthetic fixtures ONLY. Caller MUST use BEGIN + target guard + ROLLBACK.
-- The sole legacy-table exception is the inactive user explicitly authorized.
-- Physical user-column names were confirmed from the Development catalog.
-- This fixture never grants login and must remain rollback-only.
INSERT INTO public.users (id, name, role, is_active, email, password)
VALUES ('__emendas_b2b_synthetic_actor__', 'Emendas B2B synthetic actor', 'councilor', false, NULL, NULL);

INSERT INTO public.emendas_municipalities (id, name, state_code) VALUES
('b2b00000-0000-4000-8000-000000000001', 'Synthetic municipality A', 'SP'),
('b2b00000-0000-4000-8000-000000000002', 'Synthetic municipality B', 'SP');
INSERT INTO public.emendas_organizations (id, municipality_id, kind, name) VALUES
('b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000001', 'chamber', 'Synthetic chamber'),
('b2b00000-0000-4000-8000-000000000012', 'b2b00000-0000-4000-8000-000000000001', 'executive', 'Synthetic executive'),
('b2b00000-0000-4000-8000-000000000013', 'b2b00000-0000-4000-8000-000000000002', 'chamber', 'Synthetic other chamber'),
('b2b00000-0000-4000-8000-000000000014', 'b2b00000-0000-4000-8000-000000000002', 'executive', 'Synthetic other executive');
INSERT INTO public.emendas_exercises (id, municipality_id, year) VALUES
('b2b00000-0000-4000-8000-000000000021', 'b2b00000-0000-4000-8000-000000000001', 2026),
('b2b00000-0000-4000-8000-000000000022', 'b2b00000-0000-4000-8000-000000000002', 2026);
INSERT INTO public.emendas_authors (id, municipality_id, organization_id, display_name)
VALUES ('__emendas_b2b_author__', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'Synthetic author');
INSERT INTO public.emendas_amendments
(id, municipality_id, organization_id, exercise_year, number, status, version, created_at, updated_at) VALUES
('b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 2026, 'B2B-SYNTHETIC', 'elaboration', 1, '2026-11-06T12:00:00-03:00', '2026-11-06T12:00:00-03:00'),
('b2b00000-0000-4000-8000-000000000032', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000012', 2026, 'B2B-SYNTHETIC', 'elaboration', 1, '2026-11-06T12:00:00-03:00', '2026-11-06T12:00:00-03:00');
INSERT INTO public.emendas_amendment_authors
(municipality_id, amendment_organization_id, amendment_id, author_organization_id, author_id)
VALUES ('b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000011', '__emendas_b2b_author__');
INSERT INTO public.emendas_beneficiaries (id, municipality_id, organization_id, kind, display_name)
VALUES ('b2b00000-0000-4000-8000-000000000041', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'other', 'Synthetic beneficiary');
INSERT INTO public.emendas_allocations
(id, municipality_id, organization_id, amendment_organization_id, amendment_id, beneficiary_organization_id, beneficiary_id, description, amount_minor_units, currency, fraction_digits) VALUES
('b2b00000-0000-4000-8000-000000000051', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000041', 'Synthetic allocation A', 9007199254740991, 'BRL', 2),
('b2b00000-0000-4000-8000-000000000052', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000041', 'Synthetic allocation B', 100, 'BRL', 2);
INSERT INTO public.emendas_documents
(id, municipality_id, organization_id, file_name, media_type, size_bytes, sha256, classification, recorded_at)
VALUES ('b2b00000-0000-4000-8000-000000000061', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'synthetic.pdf', 'application/pdf', 100, repeat('a',64), 'synthetic-only', '2026-11-06T15:00:00Z');
INSERT INTO public.emendas_document_references
(id, municipality_id, document_organization_id, document_id, amendment_organization_id, amendment_id)
VALUES ('b2b00000-0000-4000-8000-000000000062', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000061', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031');
INSERT INTO public.emendas_impediments
(id, municipality_id, organization_id, amendment_organization_id, amendment_id, reason_code, description, status, reported_at)
VALUES ('b2b00000-0000-4000-8000-000000000071', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000012', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'SYNTHETIC', 'Synthetic impediment', 'synthetic-only', '2026-11-06T15:00:00Z');
INSERT INTO public.emendas_reassignments
(id, municipality_id, organization_id, amendment_organization_id, amendment_id, source_allocation_organization_id, source_allocation_id, target_allocation_organization_id, target_allocation_id, amount_minor_units, currency, fraction_digits, status, created_at)
VALUES ('b2b00000-0000-4000-8000-000000000072', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000012', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000051', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000052', 100, 'BRL', 2, 'synthetic-only', '2026-11-06T15:00:00Z');
INSERT INTO public.emendas_executions
(id, municipality_id, organization_id, amendment_organization_id, amendment_id, allocation_organization_id, allocation_id, stage, amount_minor_units, currency, fraction_digits, recorded_at)
VALUES ('b2b00000-0000-4000-8000-000000000073', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000012', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000051', 'synthetic-stage', 100, 'BRL', 2, '2026-11-06T15:00:00Z');
INSERT INTO public.emendas_domain_events
(event_id, type, version, municipality_id, source_organization_id, destination_organization_id, occurred_at, correlation_id, payload, classification)
VALUES ('b2b00000-0000-4000-8000-000000000081', 'synthetic.event', 1, 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000012', '2026-11-06T12:00:00-03:00', 'b2b00000-0000-4000-8000-000000000081', '{"synthetic":true}', 'synthetic-only');
INSERT INTO public.emendas_audit_events
(id, municipality_id, organization_id, actor_id, action, resource_type, resource_id, occurred_at, correlation_id, version)
VALUES ('b2b00000-0000-4000-8000-000000000082', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', '__emendas_b2b_synthetic_actor__', 'synthetic.action', 'amendment', 'b2b00000-0000-4000-8000-000000000031', '2026-11-06T15:00:00Z', 'b2b00000-0000-4000-8000-000000000081', 1);
INSERT INTO public.emendas_amendment_revisions
(id, municipality_id, organization_id, amendment_id, version, snapshot, recorded_at, actor_id, correlation_id)
VALUES ('b2b00000-0000-4000-8000-000000000083', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', 'b2b00000-0000-4000-8000-000000000031', 1, '{"synthetic":true}', '2026-11-06T15:00:00Z', '__emendas_b2b_synthetic_actor__', 'b2b00000-0000-4000-8000-000000000081');
INSERT INTO public.emendas_memberships
(id, municipality_id, organization_id, user_id, status, valid_from, valid_until)
VALUES ('b2b00000-0000-4000-8000-000000000084', 'b2b00000-0000-4000-8000-000000000001', 'b2b00000-0000-4000-8000-000000000011', '__emendas_b2b_synthetic_actor__', 'active', '2026-11-06T15:00:00Z', NULL);
