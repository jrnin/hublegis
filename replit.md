# Sistema de Gerenciamento Legislativo

## Overview
This is a comprehensive legislative management system designed for municipal chambers. It streamlines legislative processes, manages events, documents, activities, and users. The system includes both administrative interfaces for chamber staff and public-facing pages to promote transparency and citizen engagement. Its core capabilities include managing legislative activities, events, and documents, with robust authentication, file management, and a dedicated public interface. The vision is to provide a complete digital solution for municipal legislative bodies, enhancing efficiency and public access to information.

## User Preferences
Preferred communication style: Simple, everyday language.

## Procurement module

- Administrative workspace: `/procurement`, with Licitações, Fornecedores and Contratos; public consultation: `/licitacoes`, `/licitacoes/:id` and `/contratos`.
- Authenticated staff can consult; administrators can create and change records, register the winning supplier and link contracts. New tenders start as `Em andamento`.
- Registration uses a staged form. Its completion percentage describes registration, not the legal stage of the procurement.
- Process changes, attachment metadata/withdrawals, supplier changes and contract extensions retain audit history. Withdrawn documents remain identified and available for historical transparency; there is no destructive administrative delete.
- In the Contratos tab, **Aditivos** opens term registration and consultation. Upload documents on the tender page with type Aditivo and select the contract first. Each term records its number, signature, description, nature, new end date and/or increase/reduction, and supporting files. Only administrators register terms; staff and the public can consult them.
- Term effects, contract version and audit event commit together. Money uses PostgreSQL decimal arithmetic; notices and validity use the resulting contract end date. Registration snapshots remain available separately from current values. After a term exists, direct contract edits cannot overwrite value or signature/start/end dates. Terms cannot be edited or deleted; withdrawn supporting documents remain available and cannot be moved to another contract or reclassified.
- Public responses exclude supplier contact details, full individual CPF and internal audit snapshots. Contract validity is calculated from the recorded dates in America/Sao_Paulo; the alert threshold is configurable per contract.
- Contract expiry email settings and delivery/attempt history are administrator-only in the Contratos tab. Resend uses the existing connector, with an explicitly configured verified sender and recipients; sending starts disabled. Persistent jobs deduplicate by contract/end date/recipient, revalidate current validity, and keep immutable provider payloads and idempotency keys. Failed/uncertain sends retry at most five times within 23 hours; older uncertain sends require checking Resend instead of risking duplicates. Accepted messages are polled for delivery/bounce status.
- The contract notice worker checks at startup and every five minutes **while the application process is running**. A sleeping/stopped server does not run timers; use an always-running runtime for uninterrupted deadline checks. No real emails are sent by procurement tests.
- `npm run procurement:notify` performs one bounded pass for an independent scheduler using the same connector, database, locks and deduplication as the web worker. Initialize the web application once to create the additive schema before scheduling it. The command needs the existing database and Resend connection in its runtime; it never changes recipients or enables sending. Runtime/scheduling configuration is separate from code and has not been changed automatically.
- Procurement attachments use Cloudflare R2, selected by `PROCUREMENT_STORAGE_PROVIDER=r2`, with `CLOUDFLARE_R2_ACCOUNT_ID` and `CLOUDFLARE_R2_BUCKET`. The existing Cloudflare connector owns authentication; no additional S3 credentials are stored in the app. Files are served through the application's public attachment route, not direct bucket URLs. Existing App Storage paths remain readable through their original provider. There is no silent storage fallback. The live transport check is `npx tsx scripts/verify-procurement-r2.ts`, using an isolated database and removing its own temporary object.
- The additive procurement migration initializes at application startup without changing legacy tables. Tests: `npm run test:procurement` and `npm run test:procurement-e2e` (the latter uses built UI, an isolated database, files and authentication fixtures).

## System Architecture

### Auxiliary session audio and AI drafts

- In **Atas e Relatórios → Áudio e IA**, authorized session staff can upload multiple audio excerpts (MP3, WAV, OGG, FLAC, M4A, WebM; maximum 12 MiB each). Files use the existing authenticated Cloudflare R2 document transport; development retains the project's isolated storage behavior.
- In **Gestão de Oradores**, an operator can optionally record the active speech from the computer's selected microphone. Recording is off by default, starts only when the speech timer starts, pauses/resumes with that timer, and is saved to authenticated R2 when the speech ends (up to 20 MiB). The record and playback remain available only to authorized session staff; the operator must inform participants before recording.
- Generation requires explicit consent to send the selected audio to Google Gemini and may incur provider charges. The server uses `GOOGLE_API_KEY` with access to Gemini and `gemini-2.5-flash`; the existing YouTube key is not proof of Gemini access. Provider refusal, timeout, blocked content or incomplete output produces an explicit error, never fabricated fallback text or an automatic retry. Real AI calls are disabled in development.
- Generated transcription and summary are private, auxiliary and labelled AI-generated even after review. Original outputs remain preserved; optimistic edit revisions and review history retain each human save. Saving a non-reviewed edit clears its previous review marker. Generation creates a separate draft rather than overwriting reviewed material.
- Audio/AI records cannot alter attendance, ballots, proclamations, official times, minutes, approval, signature or publication; no AI text is automatically copied into minutes or official exports. The existing Mesa Diretora/admin workflow and internal signature remain unchanged.
- Additive schema: `migrations/0029_session_ai.sql` and matching shared schema definitions. The post-merge script explicitly provisions only these new tables in the confirmed Development database, never at server startup or during deployment builds; environments without these tables return a clear unavailable message.
- Optional speaker recordings use the additive `migrations/0031_session_speaker_recordings.sql` table and the explicit Development-only setup script; they are not initialized at server startup or in deployment builds.
- Tests: `npm run test:session-reports`; after `npm run build`, `npx tsx scripts/test-session-ai-ui.ts` runs browser coverage against disposable in-memory PostgreSQL, fake storage and fake AI only, without modifying application data or sending real audio.

### UI/UX Decisions
- **Color Schemes**: Primarily uses Tailwind CSS with custom theme configuration, incorporating specific color codes (e.g., green for approved, red for rejected, pink for "Projeto de Decreto Legislativo").
- **Component Library**: Leverages Shadcn/ui for consistent and modern UI components.
- **Design Approach**: Emphasizes responsive design, clean layouts, and intuitive interfaces. Examples include streamlined image galleries, simplified login, and clear visual indicators for required fields and legislative statuses.
- **Visual Enhancements**: Incorporates subtle animations, hover effects, gradient stylings, and enhanced typography for an improved user experience.
- **Layout Optimization**: Applied max-w-7xl container width across all public pages for better margin utilization and consistent screen width usage. Redesigned public menu as a centered floating bar. 'Último Evento' component configured for exclusive display on the homepage. Implemented responsive 3-column layout (50%, 25%, 25%) on the homepage for widget optimization. Mini Instagram banner added to the third column. Interface tabs implemented on councilor detail pages for "Indicações," "Requerimentos," and "Moção" with real-time loading of recent records. Added strategic two-column section with social media access (Instagram, Facebook, eOuve) in compact 1/3 width column and banner carousel in spacious 2/3 width column, featuring minimal spacing design and modern hover effects.
- **Image Standardization**: Implemented uniform 3:4 (portrait) aspect ratio for all councilor images on the homepage.
- **MegaMenu**: Implemented a two-column MegaMenu for "Transparência" and "Atividades Legislativas" with specific icons, explanatory descriptions, and automatic hover functionality.

### Technical Implementations
- **Backend**: Express.js with TypeScript, PostgreSQL database with Neon serverless connection (Drizzle ORM), full DatabaseStorage implementation, Replit Auth for session management, object storage integration, and Resend for emails.
- **Frontend**: React 18 with TypeScript, Wouter for routing, TanStack Query for state management, React Hook Form with Zod validation.
- **Mobile**: React Native with Expo, React Native Paper for UI, React Navigation v6, and Context API for authentication.
- **Database Schema**: Comprehensive schema including Users, Legislatures, Events, Legislative Activities, Documents, Committees, News System, Voting System, and Timeline.
- **Authentication**: Replit Auth, session-based authentication, role-based access control (admin, councilor, public), email verification, and password reset.
- **File Management**: Complete Object Storage integration with organized directory structure, SimpleFileUploader component, presigned URL uploads, ACL policy management, seamless document creation workflow, comprehensive document details page with embedded PDF viewer. Public legislative document system fully operational with documents stored in `/public/legislative-documents/` and accessible via `/api/files/activities/[ID]` endpoint.
- **Legislative Activity Management**: Supports various activity types, detailed workflow statuses, 1:N relationship with events, "Regime de Tramitação" field, and complete exercise year system allowing duplicate activity numbers across different exercise years.
- **Event Management**: Comprehensive CRUD, association with legislative activities and documents, attendance tracking, and committee meeting integration.
- **Voting System**: Event-category based voting, individual and administrative voting interfaces, real-time statistics, and optimistic updates.
- **News System**: Public and administrative interfaces, complete Object Storage integration for image uploads with automatic ACL policy configuration, category filtering, and social sharing. News images are stored directly in the public directory for seamless public access.
- **Comments System**: Advanced comment functionality with mentions (@events, #activities, !documents) and deletion.
- **Timeline System**: Comprehensive audit trail tracking user actions across major system components (activities, documents, voting, attendance, comments).
- **User Management**: Support for admin, councilor, and executive roles with comprehensive profile information display.
- **Metrics Visualization**: Councilor-specific performance metrics with Recharts library integration, including presence tracking, voting statistics, activity distribution by type, and monthly attendance charts. Real-time data visualization with bar charts and pie charts.
- **Accessibility**: Comprehensive floating accessibility widget positioned on the left side with features including: high contrast mode, dark mode, adjustable font size (12-24px), text spacing enhancement, reading mode with serif fonts, sound controls, and settings persistence via localStorage.
- **Public Interface**: Responsive pages for transparency, browsing legislative activities, document access, councilor profiles with slug-based URLs, and news.
- **Dashboard Widgets**: Displays recent events and legislative activities.
- **Search and Filtering**: Robust search and filtering capabilities across activities, events, and news.
- **Backup System**: Complete production-ready backup system with automated shell scripts for database and file backups, web interface at /system-backups, and retention policy (7 days).
- **Contact Form**: Fully functional contact form with email destination, comprehensive validation, error handling, and Resend integration.
- **Object Storage**: Full production-ready integration with Google Cloud Storage backend, organized directory structure (/.private/ and /public/), SimpleFileUploader component, presigned URL direct uploads, and seamless avatar upload functionality. Public legislative documents stored in `/public/legislative-documents/` with unrestricted access.
- **Real-time Features**: WebSocket support for notifications.
- **Search System**: Global site search functionality with real-time results across activities, events, documents, news, and users. Features include visual type indicators, case-insensitive ILIKE queries, authentic database results, and optimized SQL queries.
- **Public Voting Statistics**: Comprehensive public API for voting statistics allowing public access to legislative voting data without authentication.
- **Avatar Display**: Resolved avatar display issues in both public and administrative environments by converting avatar URLs to `/public-objects/` format.
- **Public Document Download System**: Fixed public document download functionality for legislative activities, streaming PDF files directly from Object Storage.
- **Document Creation System**: Implemented automatic document numbering system, corrected Zod validation schema, and added error handling for Object Storage operations. System now saves file paths in the database for transparency. Expanded document types (including Regimento Interno) and increased maximum file upload size to 20MB.
- **YouTube Integration**: Configured `GOOGLE_API_KEY` and activated live YouTube integration to display current legislative sessions directly from the official municipal chamber YouTube channel.
- **Political Party Display**: Implemented political party badge display functionality on councilor detail pages with proper database integration and visual styling using white/transparent badges in the hero section.
- **Activity Pagination**: Implemented paginated view for legislative activities on councilor detail pages with 4 records per page, including navigation controls (Previous/Next buttons and page numbers) and record count display.
- **Latest Activities by Type Section**: Implemented 3-column responsive section on homepage displaying latest legislative activities by type (Indicações, Projetos de Lei, Moções). Features real-time database integration, 2 records per type, 40-character description limit, clickable cards with proper routing, and visual type indicators with icons and colors. API endpoint `/api/public/latest-activities-by-type` provides structured data with activity details including authors, dates, and status.

## External Dependencies
- **Database**: PostgreSQL (`@neondatabase/serverless`), Drizzle ORM, Drizzle Kit.
- **Authentication**: Replit Auth system.
- **Email**: Resend through the Replit connector.
- **File Processing**: Multer.
- **Validation**: Zod.
- **UI Framework**: Radix UI primitives.
- **Build Tools**: Vite (frontend), esbuild (backend).
- **Runtime**: tsx.
- **Styling**: PostCSS, Tailwind CSS.
- **Monitoring**: New Relic APM.
- **Weather API**: Open-Meteo API.