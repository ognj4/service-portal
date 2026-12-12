# Technical Service Portal

## Project Requirements & Technical Specification

**Document status:** Baseline specification for planning and
implementation\
**Version:** 1.0\
**Date:** 26 November 2026\
**Language:** English\
**Hosting decision:** Open --- cloud provider and hosting architecture
will be selected separately

------------------------------------------------------------------------

## 1. Purpose and Document Status

This document is the central requirements baseline for the Technical
Service Portal. It is intended to support:

-   Development using AI coding tools.
-   Engagement and briefing of external software developers.
-   Project estimation, budgeting and scheduling.
-   Implementation, testing, maintenance and future expansion.

The document distinguishes confirmed requirements from recommended
implementation choices and future possibilities. A recommendation is not
a binding requirement unless explicitly marked as such.

### 1.1 Requirement terminology

  -----------------------------------------------------------------------
  Label                               Meaning
  ----------------------------------- -----------------------------------
  **MUST**                            Mandatory requirement for the
                                      agreed initial release unless
                                      explicitly assigned to a later
                                      phase.

  **SHOULD**                          Recommended requirement; may be
                                      prioritized after estimation and
                                      design review.

  **MAY**                             Optional capability.

  **FUTURE**                          Not part of the initial release;
                                      architecture should avoid
                                      unnecessarily blocking it.

  **OPEN**                            Decision has intentionally not been
                                      made.
  -----------------------------------------------------------------------

### 1.2 Project status and decision rules

-   The functional scope and user-facing behaviour described as
    confirmed in this document are the agreed baseline.
-   The hosting/cloud provider is deliberately **OPEN**. Microsoft Azure
    is a candidate, not a confirmed decision.
-   Technology choices in Section 17 are recommendations for evaluation,
    not a commitment to a particular vendor or hosting provider.
-   Any change to scope, data model or user permissions should be
    recorded in a decision log and reflected in this document.

------------------------------------------------------------------------

## 2. Project Overview

The Technical Service Portal is a responsive web application providing
registered users with centralized access to product information,
technical documentation, spare parts data, exploded-view drawings and
service information for multiple brands.

The portal will contain a structured catalogue of approximately 5,000
product models and is expected to support 500+ registered users. These
figures are planning estimates, not a guarantee of simultaneous
concurrent usage.

The portal is intended for use by service personnel, dealers, business
partners and other registered users who need reliable product and
service information. The initial user role is read-only. Content
creation and maintenance are performed by company administrators.

### 2.1 Business objectives

1.  Centralize product and technical information in one searchable
    portal.
2.  Make current and historical product documentation easier to find.
3.  Connect product models, variants, spare parts, assemblies and
    drawings.
4.  Provide interactive exploded-view functionality where SVG data is
    available and mapped.
5.  Direct users to the correct regional Agromarket webshop article or
    search result.
6.  Improve consistency and completeness of product data.
7.  Allow administrators to maintain the catalogue without developer
    intervention for routine content changes.
8.  Support gradual migration and enrichment of existing PDF, SVG, Excel
    and CSV information.

### 2.2 Target scale

  -----------------------------------------------------------------------
  Measure                                                  Planning value
  ------------------------------ ----------------------------------------
  Registered users                                                   500+

  Product models                                      Approximately 5,000

  Brands                                                         Multiple

  Product categories                                Multi-level hierarchy

  Document languages              Multiple languages may be included in a
                                                          single document

  Main document formats                                      PDF and DOCX

  Exploded-view formats                                       PDF and SVG
  -----------------------------------------------------------------------

The solution must be designed so that the catalogue and file repository
can grow beyond these initial estimates.

------------------------------------------------------------------------

## 3. Scope

### 3.1 Included in the initial release

-   English-only application interface.
-   Self-registration and authentication for users.
-   Three roles: Registered User, Admin and Super Admin.
-   Product catalogue with brands, categories, models, years and
    revisions.
-   Product detail pages and technical specifications.
-   Global search for products, models and spare parts.
-   Favorites and Recently Viewed.
-   Technical document upload, preview, download, metadata and version
    history.
-   Support for one PDF containing multiple language sections.
-   Spare parts catalogue and model/assembly compatibility.
-   PDF exploded-view display.
-   SVG exploded-view display with interactive mapping where available.
-   Admin mapping of drawing positions to spare parts.
-   Regional webshop direct links.
-   Webshop API integration where a suitable API exists and is approved.
-   Service Information and Service Bulletin module.
-   In-portal and email notifications.
-   Admin dashboard and content management.
-   Excel/CSV import and bulk document upload.
-   Audit history for administrative changes.
-   Responsive desktop, tablet and mobile browser experience.
-   Download of permitted documents and drawings.

### 3.2 Explicitly excluded from the initial release

-   QR code generation and QR-based access.
-   Offline application mode or offline synchronization.
-   Serial-number-based product identification.
-   AI assistant.
-   OCR-based document processing.
-   Full-text search inside PDF/DOCX contents.
-   Product comparison tool.
-   Native iOS or Android applications.
-   Automatic conversion of every PDF exploded view into an interactive
    SVG.
-   Automatic webshop stock, price or cart functionality unless a
    suitable API is available and separately approved.

### 3.3 Future-compatible design

The architecture and data model SHOULD avoid blocking later
implementation of OCR, document-content search, QR codes, product
comparison, AI assistance and additional integrations. These features
must not be represented as delivered functionality in the initial
release.

------------------------------------------------------------------------

## 4. User Roles and Permissions

The application will use three roles only. Additional specialist roles
are not required for the initial release.

### 4.1 Registered User

Registered users have read-only access to published portal content.

**Permissions:** - Register and sign in. - View published brands,
categories, products and model revisions. - Search products, models and
spare parts. - View and download published documentation. - View spare
parts lists and exploded drawings. - Use interactive SVG drawing
functionality where available. - Open regional webshop links. - View
published service information and bulletins. - Receive in-portal and
email notifications. - Add and remove Favorites. - View and clear
Recently Viewed history. - Manage basic account details and notification
preferences, where provided.

**Restrictions:** - Cannot create or edit catalogue content. - Cannot
upload or publish documents. - Cannot change product, part or drawing
data. - Cannot access administrative functions.

### 4.2 Admin

Admins manage operational portal content.

**Permissions:** - All Registered User capabilities. - Create, edit,
archive and maintain brands, categories, products, model years and
revisions. - Maintain technical specifications and product
identification data. - Upload, edit metadata, version, publish,
unpublish and archive documents. - Manage spare parts, assemblies,
compatibility and supersession relationships. - Upload PDF and SVG
drawings and map SVG elements to parts. - Manage webshop links and
market mappings. - Create and maintain service bulletins and service
information. - Import product and spare-part data using Excel/CSV. -
Perform bulk document uploads. - View and manage ordinary user accounts,
including deactivation where permitted. - View administrative activity
logs.

**Restrictions:** - Cannot create, promote, demote or manage Admin/Super
Admin role assignments. - Cannot change Super Admin-only security or
system settings.

### 4.3 Super Admin

Super Admin has all Admin permissions, plus: - Create, edit, deactivate
and manage Admin accounts. - Assign and revoke Admin roles. - Manage
system-level settings and integrations. - Manage security-related
configuration. - Manage global reference data and configuration that is
restricted from Admin users.

The system SHOULD support more than one Super Admin account while
ensuring that privileged access is controlled.

### 4.4 Authorization principles

-   All non-administrative content access requires authentication.
-   All registered users can view all content marked Published;
    document-level access segmentation is not required.
-   Draft, unpublished and archived content is not visible to ordinary
    users.
-   Authorization must be enforced by the backend API, not only by
    hiding interface elements.
-   Administrative actions must be recorded in an audit log.

------------------------------------------------------------------------

## 5. Application Language and Localization

### 5.1 Interface language

**Confirmed requirement:** the application interface is English only.

All navigation, labels, buttons, validation messages, notifications,
administrative screens and system-generated interface text must be in
English.

The initial release does not require a Serbian or other translated user
interface.

### 5.2 Document languages

Document language is independent of application language.

A single PDF may contain multiple language editions of the same manual,
for example English, Serbian, Slovenian, Hungarian and other languages.
The portal must store and display that file as one document while
allowing administrators to record its available languages as metadata.

The portal must not assume that each language is stored as a separate
PDF.

------------------------------------------------------------------------

## 6. Product Catalogue

### 6.1 Catalogue hierarchy

The catalogue should support the following logical hierarchy:

**Brand → Category → Subcategory → Product Model → Model Year /
Revision**

The category structure must support multiple levels. The exact category
names and taxonomy are maintained by Admin users and may be updated
without code changes.

Examples of top-level categories may include Motorized, Electric,
Battery-powered, BEV, Pools, Pneumatics and Pallet Trucks. These are
examples and should be reconciled with the approved company taxonomy
during data migration.

### 6.2 Product model and revisions

**Confirmed requirement:** one product model is displayed as a single
model with a selection of year and revision.

A base model may therefore have multiple technical versions, such as: -
Model year 2024, Revision A. - Model year 2025, Revision B. - Model year
2026, Revision C.

Each year/revision record may have its own: - Technical
specifications. - Product images. - Manuals and other documentation. -
Spare parts compatibility. - Assemblies and exploded drawings. -
Production or serial-number ranges, if data is available. - Market
applicability. - Status (active, discontinued or archived).

The portal must preserve historical versions. Updating a newer revision
must not overwrite information belonging to an older revision.

### 6.3 Product model fields

The data model SHOULD support, as applicable: - Brand. - Category and
subcategory. - Commercial product name. - Model designation. - Article
number / product code. - Factory or OEM model designation. - OEM
manufacturer. - Description. - Product images. - Market availability. -
Model year. - Revision identifier. - Lifecycle status. - Related or
successor models. - Created/updated timestamps and responsible
administrator.

Not every field must be mandatory for every product category.

### 6.4 Technical specifications

Technical specifications must support category-specific attributes. For
example, a lawn mower, chainsaw, battery tool and pool product do not
share the same specification set.

Admins SHOULD be able to configure specification attributes by category
without requiring code changes. Attributes should support: - Display
name. - Internal key. - Data type (text, number, boolean, selection,
measurement). - Unit of measurement. - Display order. - Whether the
attribute is searchable or filterable. - Whether it is required for a
category.

Values must be stored in a structured form where practical, rather than
as one unstructured description field.

### 6.5 Product identification data

The model may support: - Model/type designation. - Article number. -
EAN/barcode. - Rating plate image. - Declaration or label image. -
Production year or batch. - Serial-number format or range, if supplied
as product data.

Serial-number-based lookup and identification are explicitly excluded
from the initial release. Storing relevant identification metadata for
reference is not the same as implementing serial-number identification.

### 6.6 Product detail page

A product detail page should include: 1. Product name, brand and
category. 2. Model year/revision selector. 3. Product image gallery. 4.
Technical specifications. 5. Available documentation. 6. Spare parts and
assemblies. 7. Exploded views. 8. Related service information and
bulletins. 9. Related/successor products where data exists. 10.
Favorites control. 11. Recently Viewed tracking. 12. Relevant webshop
links where applicable.

The page must clearly identify the selected year/revision so users do
not confuse documentation or parts from different versions.

------------------------------------------------------------------------

## 7. Search

### 7.1 Initial search scope

**Confirmed requirement:** global search covers: - Products. - Product
models. - Spare parts.

Search within the body of PDF or DOCX documents is not included in the
initial release.

### 7.2 Search behaviour

The search should support: - Product names and model designations. -
Article numbers and product codes. - Spare-part codes. - Spare-part
names. - OEM model or part identifiers where available. - Partial text
matching. - Exact code matching with higher priority than broad text
matches.

Where appropriate, search results should show the result type, brand,
model, part code and a short identifying description.

### 7.3 Filters

Useful filters SHOULD include: - Brand. - Product category. - Model
year/revision. - Product status. - Part category or assembly. -
Availability of documentation. - Availability of PDF/SVG exploded view.

The final filter set should be confirmed during UI/UX design.

### 7.4 Search technology

A relational database search capability, such as PostgreSQL full-text
search and indexed fields, is a reasonable initial implementation
choice. A dedicated search engine is not a mandatory requirement at this
scale unless performance testing demonstrates a need.

------------------------------------------------------------------------

## 8. Favorites and Recently Viewed

Both features are included in the initial release.

### 8.1 Favorites

-   Users can add and remove product models from Favorites.
-   Favorites are associated with the signed-in user.
-   A dedicated Favorites page is provided.
-   The system should avoid duplicate favorite entries for the same user
    and model.
-   The initial scope is product/model favorites; part and document
    favorites are not required unless separately approved.

### 8.2 Recently Viewed

-   The portal records product models viewed by a user.
-   A Recently Viewed section displays recent items.
-   Duplicate views should update the last-viewed timestamp rather than
    create an unbounded list of identical entries.
-   Users should be able to clear their history.
-   Retention limits may be configured to control storage growth.

------------------------------------------------------------------------

## 9. Technical Documentation Management

### 9.1 Document types

The document taxonomy should support: - Owner Manual / User Manual. -
Quick Start Guide. - Workshop Manual / Service Manual. - Service
Information / Technical Note. - Service Bulletin / Technical Bulletin. -
Spare Parts List. - Exploded View. - Technical Drawing. - Wiring
Diagram. - Declaration of Conformity. - Certificates. - Other.

Admins should be able to maintain the document-type list.

### 9.2 Supported formats

Initial formats: - PDF. - DOCX.

PDF is the primary browser-preview format. Original DOCX files must be
preserved. If browser preview is required for a DOCX, the system should
generate a PDF preview in a background process while retaining the
original DOCX file.

The portal must not silently replace or discard the uploaded source file
during conversion.

### 9.3 Document metadata

Each document record should support: - Document title. - Document
type. - Linked product model(s). - Linked year/revision(s), where
applicable. - Available languages. - Market applicability, where
relevant. - Document revision/version. - Issue or publication date. -
Original filename. - Stored file reference. - Optional generated preview
reference. - Status: Draft, Published or Archived. - Uploaded by and
upload timestamp. - Last modified by and timestamp. - Optional
description or notes.

One document may be linked to multiple models or revisions where the
same document applies to them.

### 9.4 Multi-language PDF

A single PDF may contain multiple language sections. The portal must: -
Store the complete PDF as one file. - Allow multiple available-language
values to be recorded. - Display the available languages on the document
detail or listing view. - Allow users to preview and download the
complete PDF. - Avoid requiring separate uploads for each language.

The system is not required to split the PDF into language-specific files
or automatically detect its language sections.

### 9.5 Document versioning

-   New versions must not overwrite historical source files.
-   The system must retain version metadata and upload history.
-   The current published version should be clearly identified.
-   Ordinary users should see the current published version by default.
-   Whether historical versions are exposed to ordinary users or only
    administrators may be configured/confirmed during detailed design.
    Historical versions must remain available to administrators for
    traceability.
-   Replacing a document should create a new version rather than destroy
    the old one.

### 9.6 Document visibility

-   All published documents are visible to all registered users.
-   Draft and archived documents are not visible to ordinary users.
-   No per-user or per-document permission segmentation is required in
    the initial release.

### 9.7 Upload and publication workflow

Recommended workflow: 1. Admin selects a product/model or opens document
management. 2. Admin uploads one or more files. 3. System validates file
type, size and basic file integrity. 4. Admin enters or confirms
metadata. 5. Files are stored in the configured file-storage service. 6.
If required, a background process creates a PDF preview from DOCX. 7.
Admin reviews the document record. 8. Admin publishes the document. 9.
The published document becomes available to all registered users.

The system should provide clear error feedback for failed uploads or
conversions.

------------------------------------------------------------------------

## 10. Spare Parts Catalogue

### 10.1 Core concept

Spare parts should be stored as reusable records. A single canonical
spare part may be used by multiple product models, revisions and
assemblies.

The relationship between products and parts must not require duplicate
creation of the same part record for every model.

### 10.2 Spare part fields

The data model should support: - Part number / article code. - Part
name. - Description. - OEM part number, where applicable. - Part image,
where available. - Status (active, discontinued, archived). -
Replacement/successor part. - Webshop market mappings. - Created/updated
metadata.

### 10.3 Model and assembly relationships

A product model/revision may contain multiple assemblies or
subassemblies, such as: - Engine. - Cylinder. - Clutch. - Chain brake. -
Starter. - Fuel tank. - Handle.

Each assembly may contain multiple drawing positions and part
relationships.

For each position, store: - Drawing position number. - Stable unique
drawing-item identifier. - Linked canonical spare part. - Quantity
required. - Optional notes. - Applicable model/revision and assembly.

Position numbers may repeat across different drawings. Therefore,
position number alone must never be used as the unique database
identifier.

### 10.4 Compatibility and Where Used

The system should support: - One part used by multiple models. - One
part used by multiple revisions where applicable. - A Where Used view
showing known compatible models. - Compatibility notes or applicability
constraints. - Different parts for different model revisions.

Compatibility must be based on explicit data relationships, not guessed
from similar names or codes.

### 10.5 Part supersession

The system should support replacement relationships: - Old part →
replacement part. - Discontinued status for the old part. - Effective or
applicability notes where supplied. - A visible indication of the
replacement part.

The system should preserve the history of supersession rather than
rewriting historical drawing data to point to a new part without
traceability.

### 10.6 Spare parts list

A spare parts list should display, as applicable: - Position. - Part
number. - Part name. - Quantity. - Replacement/successor indication. -
Webshop link.

The list must be linked to the appropriate model/revision and assembly.

------------------------------------------------------------------------

## 11. Exploded Views and Interactive Drawings

### 11.1 Supported formats

Both formats are required: - PDF for original drawing viewing and
download. - SVG for vector display and interactive functionality.

A drawing may have PDF only, SVG only, or both. The database must
support gradual enrichment: an existing PDF drawing can be published
first, with an SVG added later.

### 11.2 PDF functionality

For PDF drawings: - Browser preview. - Zoom and pan where supported by
the viewer. - Download. - Association with a product model/revision and
assembly. - Link to the corresponding spare parts list.

A PDF-only drawing is valid content and must not be blocked from
publication because it is not interactive.

### 11.3 SVG interactive functionality

Where an SVG is available and mapped: - Display the SVG in the
browser. - Support zoom, pan and fit-to-view. - Allow selection of
mapped drawing positions. - Highlight the selected drawing element. -
Link a drawing position to the correct spare-part record. - Synchronize
drawing selection with the corresponding spare-parts table row. -
Selecting a table row highlights the corresponding drawing element. -
Allow the user to open additional part information and the relevant
webshop link.

### 11.4 Hover and click behaviour

Recommended interaction: - Hover on desktop: show a short tooltip with
position number and part name. - Click/tap: open a detail popup or
information panel. - Selecting a row in the parts table: highlight the
matching SVG element. - On touch devices, click/tap is the primary
interaction; hover must not be required.

The part popup may include: - Position number. - Part number. - Part
name. - Quantity. - Description. - Replacement part information. -
Webshop link.

### 11.5 Drawing management

Admin must be able to: - Upload PDF and/or SVG. - Associate the drawing
with a model, revision and assembly. - Enter drawing metadata. - Map SVG
elements to drawing positions and spare-part records. - Preview the
drawing. - Validate missing or duplicate mappings. - Save as Draft and
publish when ready.

A drawing can be published as a PDF even if SVG mapping is incomplete.

### 11.6 SVG data requirements

SVG files used for interaction should have stable element identifiers or
another maintainable mapping method. Mapping must not rely only on
visual coordinates that can change when the drawing is edited.

Original source drawings should be retained where required by the
business workflow. The portal is not responsible for automatically
reconstructing clean SVGs from low-quality PDFs or raster images.

### 11.7 Progressive completion indicators

For each assembly/drawing, the system should track: - PDF Available. -
SVG Available. - Interactive Mapping Complete. - Spare Parts List
Complete.

These indicators allow administrators to monitor gradual migration from
static drawings to interactive catalogues.

------------------------------------------------------------------------

## 12. Webshop Integration

### 12.1 Initial behaviour

**Confirmed requirement:** direct webshop links are required, with API
integration where a suitable API exists.

The portal must support market-specific links. Regional webshop sites
are separate and must not be treated as one universal domain.

### 12.2 Market-specific mapping

A part may have different webshop mappings by market. The data model
should support: - Market/country identifier. - Webshop name or
identifier. - Article code used on that webshop. - Direct URL or
configurable URL template. - Link status/validation metadata. - Optional
external product identifier.

URL patterns must be configurable rather than hard-coded throughout the
application.

### 12.3 Direct links

-   Clicking a part's webshop link opens the relevant regional webshop
    page or search result.
-   Admin can add, edit and remove mappings.
-   Missing links should be identifiable in the Admin Panel.
-   The portal should not invent or infer a product URL where no
    verified mapping exists.

### 12.4 API integration

If a supported and approved webshop API exists, the architecture may
integrate it for additional information such as: - Product identity. -
Price. - Availability or stock. - Product URL.

The exact API scope depends on the API documentation, authentication
method, commercial permissions and technical availability. No API
capability should be assumed before verification.

Add-to-cart or order placement is not part of the confirmed initial
scope.

------------------------------------------------------------------------

## 13. Service Information and Notifications

### 13.1 Service information module

The portal must support a dedicated area for: - Service Bulletins. -
Technical Bulletins. - Service Information. - Technical Notes. - Known
Issues. - Repair Instructions. - Technical Modifications. - Replacement
Instructions.

### 13.2 Service information fields

Records should support: - Bulletin/information number. - Title. -
Summary. - Type. - Brand. - Related product models. - Related
year/revisions, where applicable. - Serial-number applicability
text/range where supplied (not for lookup). - Issue date. - Available
languages. - Attached PDF/DOCX file. - Status. - Created/updated
metadata.

### 13.3 Product association

Relevant service information should appear on the associated product
detail page. A separate global list/search view should also be
available.

### 13.4 Notifications

**Confirmed requirement:** notifications are delivered both in the
portal and by email. Email notifications are intended for all registered
users.

Events may include: - Publication of a new Service Bulletin. -
Publication of important Service Information. - Publication of a
relevant technical update. - Publication of a new document version where
the company considers the change important.

The notification policy must avoid sending duplicate messages for the
same event. Administrators should be able to identify whether a
notification has been created and dispatched.

The precise email delivery provider and operational limits are
implementation decisions. The system should support reliable delivery,
logging and retry handling.

------------------------------------------------------------------------

## 14. Admin Panel

The Admin Panel should be part of the same application, protected by
role-based routes and backend authorization. A separate standalone
administration application is not required.

### 14.1 Dashboard

The dashboard SHOULD display: - Number of brands. - Number of
categories. - Number of product models. - Number of model year/revision
records. - Number of spare parts. - Number of documents. - Models
missing minimum documentation. - Models with PDF but no SVG. - Drawings
with incomplete interactive mapping. - Missing or invalid webshop
links. - Recent administrative activity.

### 14.2 Product management

Admin functions: - Create/edit/archive product models. - Create and
maintain model years/revisions. - Duplicate a model as a starting point
for a new revision. - Upload and manage product images. - Maintain
technical specifications. - Associate documents, drawings, parts and
service information. - Maintain related and successor models.

Deletion should be restricted where records are referenced by documents,
drawings, parts or historical revisions. Prefer archive/deactivation and
explicit relationship handling.

### 14.3 Document management

Admin functions: - Single and bulk upload. - Edit metadata. - Assign one
document to multiple models/revisions. - Record available languages. -
Create new document versions. - Preview and download source files. -
Publish, unpublish and archive. - Review conversion/upload failures.

### 14.4 Spare parts and drawings

Admin functions: - Create/edit/archive spare parts. - Link parts to
models and revisions. - Maintain assemblies and drawing positions. -
Maintain quantity per applicable position. - Maintain replacement
relationships. - Upload PDF/SVG drawings. - Map SVG elements to parts. -
Validate missing mappings. - Manage regional webshop links.

### 14.5 User management

Admin may view and manage ordinary user accounts, including deactivation
if authorized. Only Super Admin may grant or revoke Admin/Super Admin
privileges.

### 14.6 Audit log

The system must record important administrative actions, including: -
User who performed the action. - Action type. - Affected record. -
Timestamp. - Relevant before/after values where appropriate.

Audit records should be protected from ordinary modification by Admin
users.

------------------------------------------------------------------------

## 15. Data Import and Migration

### 15.1 Excel/CSV import

**Confirmed requirement:** Admin Panel plus Excel/CSV data import.

The import workflow should include: 1. Downloadable or documented import
template. 2. File upload. 3. Column mapping where practical. 4.
Validation of required fields and data types. 5. Duplicate detection. 6.
Preview of proposed changes. 7. Error and warning report. 8. Admin
confirmation. 9. Import execution. 10. Import summary and audit record.

The system must not silently import invalid or ambiguous records.

### 15.2 Bulk document upload

**Confirmed requirement:** bulk document upload.

The workflow should allow multiple PDF/DOCX files to be uploaded in one
operation. The system may suggest product associations and document
types based on filenames or metadata, but these suggestions must be
confirmed by an Admin before publication.

### 15.3 Migration planning

The initial catalogue is expected to contain approximately 5,000 models.
Migration planning should consider: - Existing Excel/CSV product data. -
Existing PDF manuals and technical documents. - Existing PDF and SVG
exploded drawings. - Existing spare parts lists. - Existing part codes
and webshop links. - Duplicate and obsolete records. - Product
year/revision identification. - Relationships between common parts and
multiple models.

A migration dry run and reconciliation report should be completed before
production import.

------------------------------------------------------------------------

## 16. User Experience and Interface

### 16.1 General requirements

-   English-only interface.
-   Responsive design for desktop, tablet and mobile.
-   Clear navigation between products, parts, documentation and service
    information.
-   Consistent display of model year and revision.
-   Clear status indicators for published content and available file
    formats.
-   Accessible controls and readable typography.
-   Loading, empty, error and success states for all key workflows.

### 16.2 Suggested main navigation

-   Home / Dashboard.
-   Products.
-   Spare Parts.
-   Service Information.
-   Favorites.
-   Recently Viewed.
-   Notifications.
-   Account.

Administrative navigation should appear only to authorized roles.

### 16.3 Download and offline use

Offline application functionality is not required. Registered users must
be able to download permitted files and use them locally outside the
portal.

------------------------------------------------------------------------

## 17. Recommended Technology Architecture

This section contains technical recommendations, not final vendor
commitments. The hosting/cloud provider remains OPEN.

### 17.1 Architectural style

**Recommendation:** modular monolith for the initial release.

The application should be separated into clear modules (catalogue,
documents, parts, drawings, notifications, users and administration)
while initially being deployed as a manageable application rather than a
distributed microservices system.

This reduces operational complexity while preserving maintainable module
boundaries.

### 17.2 Suggested application stack

  -----------------------------------------------------------------------
  Layer                   Recommended technology  Status
  ----------------------- ----------------------- -----------------------
  Frontend                Next.js, React,         Recommendation
                          TypeScript              

  Backend API             Node.js with NestJS and Recommendation
                          TypeScript              

  Database                PostgreSQL              Recommendation

  ORM/data access         Prisma                  Recommendation

  File storage            Object storage service  Required capability;
                                                  provider OPEN

  Authentication          Managed identity        Design decision
                          provider or secure      
                          application             
                          authentication          

  PDF preview             PDF.js or equivalent    Recommendation

  SVG interaction         SVG rendered and        Recommendation
                          controlled in React     

  Background jobs         Queue/worker for        Recommended capability
                          conversion and email    
                          tasks                   

  Monitoring              Provider-neutral        Required capability
                          application monitoring  

  CI/CD                   Automated build, test   Required capability
                          and deployment pipeline 
  -----------------------------------------------------------------------

The Node.js runtime should use a currently supported LTS release at
implementation time. Do not hard-code a runtime version in this
long-lived specification.

### 17.3 Backend design

The backend should expose authenticated APIs for: - Authentication and
user profile. - Product catalogue and revisions. - Technical
specifications. - Documents and versions. - Spare parts, assemblies and
compatibility. - Exploded drawings and SVG mappings. - Webshop market
mappings. - Service information. - Favorites and Recently Viewed. -
Notifications. - Admin operations. - Imports and audit logs.

Business rules and authorization must reside on the server. The frontend
must not be treated as a security boundary.

### 17.4 Database and file storage separation

-   PostgreSQL should store structured records, relationships, metadata
    and application state.
-   PDF, DOCX and SVG binaries should be stored in object/file storage,
    not as large binary objects in ordinary relational tables unless a
    specific technical reason justifies it.
-   Database records should reference stored files using stable internal
    identifiers.
-   File access must be authenticated and authorized.
-   File storage should support versioning or immutable historical
    objects as appropriate.

### 17.5 Background processing

Potential background tasks include: - DOCX-to-PDF preview generation. -
Email dispatch and retry. - Bulk import processing. - File validation
and security scanning. - Future OCR and document indexing.

Long-running tasks should not block normal user-facing API requests.

### 17.6 Cloud and hosting decision --- OPEN

The company has not yet selected a hosting provider.

Candidates may include Microsoft Azure, AWS, Google Cloud or another
suitable provider. Azure is a reasonable candidate because of the
existing Microsoft 365 environment and its managed identity, storage,
database and monitoring services. However, Microsoft 365 usage does not
technically require Azure.

Before selecting a provider, compare: - Monthly cost at expected
usage. - Managed PostgreSQL availability and cost. - Object storage cost
and download/egress charges. - Application hosting options for
Node.js. - Backup and disaster recovery. - Security and identity
integration. - Data residency and compliance requirements. - Operational
effort and required DevOps skills. - Availability and support
commitments.

The final infrastructure design, service names, region, sizing and cost
estimate must be recorded after this decision. The application
architecture should avoid unnecessary dependence on one cloud provider
where practical.

------------------------------------------------------------------------

## 18. Conceptual Data Model

The following entities describe the logical data model. Exact physical
schema, field types, indexes and constraints must be designed during
implementation.

### 18.1 Main entities

  -----------------------------------------------------------------------
  Entity                              Purpose
  ----------------------------------- -----------------------------------
  User                                Registered user account and profile

  Role                                Registered User, Admin, Super Admin

  Brand                               Product brand

  Category                            Multi-level product category

  ProductModel                        Base product model

  ProductRevision                     Year/revision-specific technical
                                      version

  ProductAttributeDefinition          Configurable specification
                                      definition

  ProductAttributeValue               Specification value for a
                                      model/revision

  ProductImage                        Product image metadata and file
                                      reference

  Document                            Logical document record

  DocumentVersion                     Uploaded source file and version
                                      metadata

  DocumentLanguage                    Available language metadata

  DocumentProductLink                 Many-to-many document/product or
                                      revision association

  SparePart                           Canonical spare-part record

  Assembly                            Model/revision assembly or
                                      subassembly

  PartCompatibility                   Relationship between part and
                                      applicable model/revision

  Drawing                             Exploded drawing record

  DrawingFile                         PDF/SVG file and version metadata

  DrawingItem                         Unique drawing position record

  SvgElementMapping                   Mapping between SVG element and
                                      DrawingItem/SparePart

  PartSupersession                    Old-to-new spare part relationship

  Webshop                             Regional webshop configuration

  WebshopPartMapping                  Part/article/URL mapping per
                                      webshop

  ServiceInformation                  Bulletin or technical information
                                      record

  ServiceInformationProductLink       Related models/revisions

  Favorite                            User-to-product favorite
                                      relationship

  RecentlyViewed                      User's recent product history

  Notification                        In-portal notification

  EmailDelivery                       Email delivery status and retry
                                      metadata

  AuditLog                            Administrative activity record

  ImportJob                           Import file, status and summary

  ImportError                         Row/field validation errors
  -----------------------------------------------------------------------

### 18.2 Important relationship rules

-   One Brand has many ProductModels.
-   Categories support parent/child relationships.
-   One ProductModel has multiple ProductRevisions.
-   One ProductRevision can have many documents, assemblies and
    drawings.
-   A Document may be linked to multiple models/revisions.
-   One SparePart may be used by multiple models/revisions.
-   One Assembly contains multiple DrawingItems.
-   Each DrawingItem has a stable unique ID and may reference a
    SparePart.
-   One Drawing may have multiple files or formats, including PDF and
    SVG.
-   One SparePart may have multiple market-specific webshop mappings.
-   One ServiceInformation record may apply to multiple
    models/revisions.
-   Favorites and RecentlyViewed are user-specific.

------------------------------------------------------------------------

## 19. API Requirements

The backend API should be documented using an API description standard
such as OpenAPI.

### 19.1 API principles

-   Version API routes, for example `/api/v1`.
-   Require authentication for protected endpoints.
-   Enforce role and record-level business rules on the server.
-   Validate all input.
-   Return consistent error structures.
-   Support pagination and filtering for catalogue and administrative
    lists.
-   Avoid returning internal storage credentials or unrestricted file
    paths.
-   Log security-relevant and administrative actions.

### 19.2 Logical API groups

Suggested groups: - `/auth` - `/users` - `/brands` - `/categories` -
`/products` - `/product-revisions` - `/specifications` - `/documents` -
`/document-versions` - `/spare-parts` - `/assemblies` - `/drawings` -
`/drawing-items` - `/webshops` - `/service-information` - `/favorites` -
`/recently-viewed` - `/notifications` - `/imports` - `/admin` -
`/audit-logs`

Exact endpoints and payload schemas are implementation deliverables and
must be documented before frontend/backend integration is finalized.

------------------------------------------------------------------------

## 20. Security and Privacy

The application will contain business documentation and account
information. Security must be included in the initial architecture.

### 20.1 Authentication

-   Self-registration for ordinary users.
-   Secure sign-in and sign-out.
-   Email verification is recommended.
-   Password reset or managed identity recovery.
-   Secure password handling if passwords are stored by the application.
-   Session/token expiry and revocation.
-   Rate limiting for authentication endpoints.

The final identity provider is an implementation decision.

### 20.2 Authorization

-   Role-based access control.
-   Backend enforcement for every protected operation.
-   Registered users can access published content only.
-   Admin and Super Admin capabilities must be separated as defined in
    Section 4.
-   Admin users cannot grant privileged roles.

### 20.3 File security

-   Validate file extensions and actual file content.
-   Apply upload size limits.
-   Scan uploaded files for malware where supported.
-   Store files outside the public web root.
-   Use authenticated access or short-lived authorized download links.
-   Prevent unauthorized access by guessing file identifiers.
-   Retain historical versions according to the document retention
    policy.

### 20.4 General security controls

-   HTTPS for all application traffic.
-   Secure secrets management.
-   Protection against common web application vulnerabilities.
-   Input validation and output encoding.
-   CSRF protection where applicable.
-   Rate limiting and abuse protection.
-   Dependency and vulnerability scanning.
-   Security logging and alerting.
-   Regular backup and restore testing.

### 20.5 Privacy

The portal should collect only user information needed for accounts,
access control and notifications. A privacy notice and retention policy
should be prepared before production launch.

------------------------------------------------------------------------

## 21. Non-Functional Requirements

### 21.1 Performance

The application should be designed for approximately 5,000 product
models and 500+ registered users.

The number of registered users does not define simultaneous concurrency.
Concurrent usage assumptions must be estimated and load-tested before
production sizing.

Performance targets (such as response-time percentiles, throughput and
concurrent sessions) must be agreed during technical design and recorded
in the deployment plan.

### 21.2 Scalability

-   Catalogue growth must not require a redesign of the data model.
-   File storage must scale independently from the relational database.
-   List endpoints must support pagination.
-   Large imports and file conversions must use background processing.
-   Database indexes must support common lookup fields and
    relationships.

### 21.3 Availability and recovery

The selected hosting provider and architecture must define: -
Availability target. - Backup frequency. - Recovery Point Objective
(RPO). - Recovery Time Objective (RTO). - Backup retention. - Restore
testing procedure.

These numerical targets remain OPEN until hosting, budget and business
requirements are known.

### 21.4 Maintainability

-   TypeScript and consistent coding standards are recommended.
-   Automated tests must cover important business rules.
-   Database migrations must be version-controlled.
-   API documentation must be maintained.
-   Environments should be separated (development, test/staging and
    production).
-   Production configuration and secrets must not be committed to source
    control.

### 21.5 Accessibility and responsive behaviour

The application should follow established web accessibility practices,
including keyboard-accessible controls, meaningful labels, adequate
contrast and responsive layouts.

------------------------------------------------------------------------

## 22. Monitoring, Backup and Operations

The production solution must provide: - Centralized application logs. -
Error monitoring. - Availability/health checks. - Database monitoring. -
Background job monitoring. - Email delivery monitoring. - Storage
capacity and usage monitoring. - Backup status monitoring. -
Administrative audit history.

Operational procedures should cover: - Deployment and rollback. -
Database migrations. - Backup restoration. - Failed document
conversion. - Failed email delivery. - Failed imports. - Account
recovery and privileged access.

Specific monitoring and backup products depend on the final hosting
provider.

------------------------------------------------------------------------

## 23. Development Phases

The following is a proposed delivery sequence. It is not a time or cost
estimate.

### Phase 1 --- Foundation

-   Confirm detailed UX and data model.
-   Establish repository, environments and CI/CD.
-   Implement authentication and roles.
-   Implement database foundation.
-   Implement base Admin Panel.
-   Implement brands and categories.

### Phase 2 --- Product Catalogue

-   Product models and year/revision selection.
-   Technical specifications.
-   Product detail pages.
-   Product image management.
-   Global product/model search.
-   Favorites and Recently Viewed.

### Phase 3 --- Documents

-   Document records and metadata.
-   PDF preview and download.
-   DOCX upload and preview conversion.
-   Multiple languages metadata for a single PDF.
-   Document version history.
-   Bulk document upload and publication workflow.

### Phase 4 --- Spare Parts and Drawings

-   Canonical spare-parts database.
-   Assemblies and compatibility.
-   Spare-parts lists.
-   PDF drawing viewer.
-   SVG viewer and mapping.
-   Drawing/table synchronization.
-   Part replacement relationships.

### Phase 5 --- Webshop and Service Information

-   Regional webshop configuration and direct links.
-   API integration if a suitable API is available and approved.
-   Service Information and Bulletin module.
-   In-portal notifications.
-   Email notifications to registered users.

### Phase 6 --- Data Migration and Launch

-   Excel/CSV import.
-   Bulk document migration.
-   Data cleanup and duplicate review.
-   Migration reconciliation.
-   Security testing.
-   Performance and load testing.
-   User acceptance testing.
-   Production deployment and operational handover.

The project team may overlap phases where dependencies permit, but core
data structures should be agreed before large-scale migration.

------------------------------------------------------------------------

## 24. Testing and Acceptance Criteria

The release must not be considered complete solely because screens have
been implemented. The following behaviours must be tested.

### 24.1 Authentication and roles

-   A visitor cannot access protected portal content.
-   A registered user can access published content.
-   A registered user cannot access Admin functions.
-   Admin can maintain content but cannot grant Admin roles.
-   Super Admin can manage Admin accounts and privileged settings.

### 24.2 Product catalogue

-   A product model can have multiple year/revision records.
-   Selecting a revision displays the correct specifications, documents,
    parts and drawings.
-   Updating a new revision does not overwrite historical revision data.
-   Category-specific specifications can be maintained.

### 24.3 Search

-   Products, models and spare parts are searchable.
-   Exact part/product codes rank appropriately.
-   Search results link to the correct record.
-   Filters do not return unrelated or unpublished records.

### 24.4 Documents

-   PDF and DOCX files can be uploaded.
-   Original DOCX files are preserved.
-   PDF preview is available for supported files.
-   A single PDF can be associated with multiple available-language
    metadata values.
-   Documents can be linked to multiple applicable models.
-   New document versions preserve historical records.
-   Only published documents are visible to ordinary users.
-   Bulk upload reports failures and does not silently publish
    unreviewed records.

### 24.5 Spare parts and drawings

-   A canonical part can be linked to multiple models.
-   Quantity is stored at the applicable assembly/drawing position.
-   Drawing position identifiers remain unique across different
    drawings.
-   PDF-only drawings can be published.
-   SVG mapping highlights the correct part.
-   Selecting a parts-table row highlights the corresponding SVG
    element.
-   Missing mappings are identifiable to Admin.
-   Replacement relationships are traceable.

### 24.6 Webshop

-   A part opens the correct regional link.
-   Different markets can have different URLs/article mappings.
-   Missing mappings are visible to Admin.
-   API-derived information is displayed only when a verified API
    integration exists.

### 24.7 Notifications

-   Publication events create in-portal notifications.
-   Email notifications are addressed to all registered users according
    to the agreed policy.
-   Failed email delivery is logged and handled.
-   Duplicate notifications are prevented or controlled.

### 24.8 Imports

-   Invalid rows are reported.
-   Duplicate detection works according to documented rules.
-   Admin can preview before confirming import.
-   Import results are auditable.
-   A failed import does not leave partially corrupted relationships.

### 24.9 Responsive and operational tests

-   Core workflows work on desktop and mobile browsers.
-   PDF/SVG viewing is usable on touch devices.
-   Downloaded files open correctly.
-   Backup restoration is tested.
-   Security and performance tests are completed against agreed targets.

------------------------------------------------------------------------

## 25. Open Decisions and Items to Confirm

The following items are intentionally not presented as confirmed
requirements.

  ------------------------------------------------------------------------
  ID                      Open item                Current position
  ----------------------- ------------------------ -----------------------
  O-01                    Cloud/hosting provider   **OPEN** --- user will
                                                   decide later

  O-02                    Hosting region and data  To be decided with
                          residency                provider

  O-03                    Monthly infrastructure   To be estimated after
                          budget                   provider comparison

  O-04                    Expected concurrent      500+ registered users
                          users                    known; concurrency not
                                                   yet specified

  O-05                    Availability, RPO and    To be agreed
                          RTO targets              

  O-06                    Identity provider        To be selected during
                                                   architecture design

  O-07                    Webshop API availability Integrate if suitable
                          and scope                API exists and is
                                                   approved

  O-08                    Historical document      Current published
                          version visibility       version shown by
                                                   default; historical
                                                   access policy to be
                                                   finalized

  O-09                    Exact product category   Use approved company
                          taxonomy                 taxonomy during
                                                   migration

  O-10                    Exact product and        Define per category
                          revision mandatory       during data modelling
                          fields                   

  O-11                    Email delivery provider  To be selected
                          and sender configuration 

  O-12                    Email                    Notifications to all
                          preference/unsubscribe   registered users
                          policy                   confirmed; detailed
                                                   preference policy to be
                                                   finalized

  O-13                    Maximum file sizes and   To be set during
                          retention policy         technical design

  O-14                    Final UI/UX design and   To be completed before
                          navigation               implementation

  O-15                    Exact performance        To be agreed and
                          targets                  load-tested

  O-16                    Historical data          Inventory and data
                          migration scope          audit required
  ------------------------------------------------------------------------

### 25.1 Confirmed decisions

The following decisions are settled:

1.  Application interface is English only.
2.  Product model is displayed with year and revision selection.
3.  Initial global search covers products, models and spare parts.
4.  Favorites and Recently Viewed are included in the initial release.
5.  QR codes are deferred to the future.
6.  Notifications are both in-portal and email.
7.  Email notifications are intended for all registered users.
8.  Admin data management includes Admin Panel, Excel/CSV import and
    bulk document upload.
9.  One PDF may contain multiple language editions of a manual.
10. PDF and SVG exploded-view formats are both supported.
11. Interactive drawing details may appear as hover tooltips and
    click/tap popups.
12. The portal supports file downloads; offline application mode is not
    required.
13. Webshop integration uses direct regional links and API integration
    if a suitable API exists.
14. Serial-number-based product identification is not required.
15. Cloud and hosting provider remain undecided.

------------------------------------------------------------------------

## 26. Future Possibilities

These features are not part of the initial release:

-   QR codes for product pages or documentation.
-   OCR for scanned documents.
-   Full-text search within PDF/DOCX.
-   AI assistant for technical documentation and troubleshooting.
-   Product comparison.
-   Advanced document intelligence and automatic metadata extraction.
-   Additional webshop API functions such as stock, price or cart
    integration.
-   Native mobile applications.
-   Offline synchronization.

Future capabilities should be evaluated against business value, data
quality, implementation cost and security implications before being
added to the delivery scope.

------------------------------------------------------------------------

## 27. Implementation Handover Requirements

Any development team or AI coding workflow using this document should
produce and maintain the following implementation artefacts:

1.  Approved UX wireframes and page flows.
2.  Detailed relational data model and ER diagram.
3.  Database migrations and seed/reference data.
4.  OpenAPI specification.
5.  Authentication and authorization design.
6.  File storage and document versioning design.
7.  SVG mapping format and administration workflow.
8.  Import templates and validation rules.
9.  Automated test suite.
10. Deployment and environment configuration.
11. Backup and recovery runbook.
12. Monitoring and incident-handling runbook.
13. Technical documentation and administrator guide.
14. Release notes and change log.

Before implementation begins, the development team must review the OPEN
items in Section 25 and identify any blocking decisions. The team must
not silently convert an OPEN item or recommendation into a confirmed
business requirement.

------------------------------------------------------------------------

## 28. Change Control

This document is the central baseline for project requirements. Changes
should be recorded with: - Change ID. - Date. - Requestor. -
Description. - Reason/business value. - Impact on scope, cost, schedule,
data model and security. - Approval status.

When a change is approved, update the relevant requirement and the
decision log. Superseded requirements should remain traceable rather
than disappearing without explanation.

------------------------------------------------------------------------

**End of specification.**
