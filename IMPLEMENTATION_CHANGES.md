# Implementation Changes Guide

This document explains the page/workspace and collaboration changes currently present in this repository. It is written for someone reading the code for the first time: each section describes what the code did before, what it does now, and why the change was made.

## Summary Of The Intended Model

The data model is:

- A **workspace** is one row in `canvas_workspaces`.
- A **page** is one row in `canvas_documents`.
- `canvas_documents.workspace_id` associates each page with its parent workspace.
- Each page has its own document ID, saved Fabric scene, base image, and realtime Socket.IO room.

This distinction matters. Two pages in one workspace must have different document IDs so edits on page 1 cannot be mistaken for edits on page 3. Two users editing the same page must open the same page document ID to exchange realtime operations.

## Before And After

| Area | Before | Now |
| --- | --- | --- |
| Workspace identity | A new image/page could create its own workspace, and the picker listed document rows as if they were workspaces. | Pages reuse a workspace ID; the Workspace picker queries parent workspaces and shows one card per workspace. |
| Page cloud persistence | Added pages were mainly local page state; a page's cloud identity was not consistently attached to page selection and upload. | Each page has or obtains a `canvas_documents` row, and its `documentId` is used when opening, replacing, and collaborating on that page. |
| Replacing a page image | An upload could be treated as a new document, or replace local canvas state without telling other users. | The upload targets the active page's document ID, replaces that document's original storage object, saves the new scene, and notifies clients in that page's room. |
| Switching pages | A rapid switch could be ignored while another switch was in progress; the canvas and realtime document could get out of sync. | Page activation is queued and opens the corresponding cloud document after saving the outgoing page and switching local page state. Document loads are also serialized and stale requests ignored. |
| Duplicating a page | The local copy could be overwritten by an empty cloud document, and copied objects could retain IDs from the source page. | The duplicate scene is used to seed its own cloud page, with new collaboration IDs and an independent base-image asset. |
| Custom 3D rotation | The custom rotation control changed visual rotation but did not report a Fabric modification, so collaboration did not reliably publish it. | A changed rotation drag emits one `object:modified` event when finished. |

## Database Schema

### `supabase/migrations/202611210001_canvas_workspaces.sql`

This migration adds the parent workspace table and the page-to-workspace relationship.

- `canvas_workspaces.id` is a generated UUID primary key.
- `name`, `created_at`, and `updated_at` identify and timestamp the workspace.
- Row-level security is enabled. The migration adds select, insert, and update policies/grants for `anon` and `authenticated`, matching the prototype's existing open-access model.
- `canvas_documents.workspace_id` is a foreign key to `canvas_workspaces.id`; deleting a workspace cascades to its pages.
- Existing document rows are each copied into a workspace using the same ID/name/timestamps. This preserves existing document links while giving each old document a parent.
- `workspace_id` is made required, and an index supports workspace/time lookups.

**Security note:** these policies are intentionally permissive for the current prototype. They do not provide user- or workspace-level authorization and should not be used as-is for a public production deployment.

## Persistence And Storage

### `src/features/editor/collaboration/canvasDocumentService.ts`

#### Types

- `CanvasDocument.workspace_id`: identifies the document's parent workspace.
- `CanvasLibraryItem.workspace_id`: optional because Storage-only fallback items may not have database metadata.
- `CanvasWorkspaceLibraryItem`: the data shape for a Workspace card. It includes the parent ID/name/timestamps, the first page document ID/name, a thumbnail URL, and page references (`id`, `name`, `imageUrl`) for restoring the page strip.
- `NewCanvasDocument.workspaceId`: optional target workspace. Omission means the service creates a workspace.
- `CanvasDocumentState`: the persisted canvas dimensions, Fabric scene, base-image object ID, and collaboration tombstones. It is still the state for a single page, not the whole workspace.

#### Functions

- `assertCanvasDocumentsAvailable()`: checks that the database document endpoint is reachable before beginning shared creation.
- `createCanvasDocument(input)`: uploads the original image, rewrites an unmodified base-image source to its public Storage URL, and inserts one `canvas_documents` row. It inserts a `canvas_workspaces` row only when `input.workspaceId` is missing. The image URL includes a timestamp query parameter to avoid clients reusing cached pixels.
- `replaceCanvasDocument(input)`: reads the target row by ID, overwrites the original image at that row's existing storage path (or uploads to a path if the row is still blank), and updates that same document row. It updates the saved image source when the base image is not modified independently. The row update uses the current `version` as an optimistic concurrency check; if another save changed the row, it reloads the latest version and retries up to three times. It reports an error if repeated changes prevent the replacement.
- `createBlankCanvasDocument(input)`: inserts a page with no original image and an empty Fabric scene by default. It reuses `workspaceId` when supplied, otherwise it creates a workspace. The optional `document` value lets callers insert a pre-populated scene instead of an empty page.
- `openCanvasDocument(documentId)`: fetches one page row and returns its document state plus an image URL. A blank page has an empty image URL; an image-backed page gets a versioned URL based on `updated_at` so replacements bypass stale browser caches.
- `listCanvasDocuments()`: still returns page/document entries for editor features that need individual saved images. It now selects `workspace_id` too.
- `listCanvasWorkspaces()`: separately queries `canvas_workspaces` and its `canvas_documents`. It groups documents by workspace, orders pages by their creation order, uses the earliest page as the page to open, chooses the first page with an image as the thumbnail source when possible, and computes the displayed workspace update time from its page rows. The returned `pages` array is used to reconstruct additional page entries after opening a workspace.

### `src/features/editor/collaboration/canvasStorageService.ts`

- `replaceOriginalImage(storagePath, storageBucket, file)` uploads to the existing Storage path with `upsert: true`. Before this addition, original uploads were non-overwriting and used a new page/document path. The replacement path now keeps one original-image object for the same page instead of accumulating an image for every replacement.
- Existing `uploadOriginalImage`, `getCanvasAssetUrl`, and derived-image upload behavior remain the storage primitives used by document creation and scene serialization.

### `src/features/editor/collaboration/pageDocumentState.ts`

- `preparePageDocumentScene(sourceScene, originalImageObjectId, createId?)` clones the source scene so it does not mutate the source page.
- For a base image (`isBaseImage === true`), it assigns the new page's `originalImageObjectId`.
- For other objects, it assigns a new ID from `createId` (default: `crypto.randomUUID()`). This prevents the source and duplicate pages from sharing collaboration object identities.
- It removes old `collabUpdatedAt` and `collabUpdatedBy` values, so the duplicate does not inherit the source page's last-edit clock.
- Other object properties, including positions, dimensions, and rotation values, are retained.

## Workspace And Collaboration Hook

### `src/features/editor/collaboration/useCanvasCollaboration.ts`

#### New module constants and storage helpers

- `WORKSPACE_CACHE_KEY`: existing cache for flat page/document library entries.
- `WORKSPACE_PARENT_CACHE_KEY`: new separate cache for parent workspace cards and their page references.
- `CURRENT_WORKSPACE_KEY`: session-storage key for the workspace currently being worked in.
- `readCurrentWorkspaceId()`: safely reads the current workspace ID from `sessionStorage`; returns an empty string if unavailable.
- `writeCurrentWorkspaceId(workspaceId)`: safely writes/removes that session key. If browser storage is blocked, the in-memory ID still works for the current component session.
- `readWorkspaceCache()`: validates cached flat page entries before using them.
- `readWorkspaceParentCache()`: validates cached workspace entries, including the first-page fields and `pages` array, before use.

#### Added React state and refs

- `workspaceItems` / `setWorkspaceItems`: the grouped workspace card list, distinct from `libraryItems` (individual pages).
- `openRequestRef`: monotonically increasing request ID. Each requested open invalidates older pending opens.
- `openDocumentQueueRef`: Promise queue that prevents multiple Fabric scene loads from running concurrently.
- `workspaceIdRef`: current workspace identity used when creating the next page.
- `workspaceDocumentIdRef`: current document identity for uploads that do not explicitly identify a page. This is separate from the workspace ID because a workspace can contain many page documents.
- Existing `documentIdRef`, `documentRef`, `versionRef`, `originalImageIdRef`, `originalImageUrlRef`, `dirtyRef`, `dirtyRevisionRef`, operation clocks, tombstones, and save queues continue to track the active page, persistence, and realtime operations. Keeping page ID and workspace ID separate is essential: the workspace groups pages, while the document ID selects one page's realtime room.

#### Workspace list functions/effects

- `refreshLibrary(force?)`: fetches flat page entries and grouped workspace entries together when Supabase is configured. If the database request fails, it falls back to Storage originals and cached entries, setting a message that explains whether only originals or cached information is available. It caches the workspace list separately from the page list.
- `openWorkspace()`: opens the workspace dialog and refreshes the list unless Storage fallback is active.
- A `useEffect` persists `libraryItems` to the old flat cache; a second effect persists `workspaceItems` to the new grouped-workspace cache.

#### Opening and binding a page

- `setActiveDocument(document, imageUrl)`: switches the collaboration refs to the opened page, stores both its `workspace_id` and its document ID, persists the workspace ID in session storage, and joins the matching Socket.IO document room.
- `flushPendingSave()`: persists a dirty active document and rejects if it remains dirty. Page activation uses this before changing the canvas so an outgoing page is not accidentally saved with the incoming page's scene.
- `openDocument(id, flushCurrent = true)`: queues the open. It optionally flushes the current page, fetches the requested page, applies its scene, then binds the document/room. It checks `openRequestRef` after asynchronous boundaries so an older click/request cannot finish later and overwrite the newer selection. `flushCurrent = false` is used by the page activation queue after that queue has already flushed the outgoing page.
- `openStorageOriginal(item)`: supports Storage-only fallback. It records any workspace ID that is available from the item or current session instead of treating that information as the active page document ID.

#### Upload, replacement, and new page creation

- `createDocument(file, targetDocumentId?)`: now accepts an explicit page ID. `existingDocumentId` is resolved once from the explicit target or the current page ref. The same value determines the ID and whether the operation calls `replaceCanvasDocument` or `createCanvasDocument`; this avoids an old mismatch where the supplied ID was used for the row but another ref decided to insert a new row.
- On replacement, `createDocument` refreshes the active page refs and baseline, rejoins the same page room, refreshes the library, and emits a `document:replaced` notification when connected.
- `createFromUpload(file, targetDocumentId?)`: forwards the optional page ID to `createDocument`; upload failures update save status and a user-visible notice.
- `createPageDocument(name, width, height, seed?)`: creates a new page document in the current workspace. With a seed, it prepares fresh page-local IDs, externalizes embedded image assets, and inserts either an image-backed document (if `seed.file` exists) or a populated blank-storage document with the provided scene. Without a seed, it creates an empty page.
- `handleDocumentReplaced(message)`: listens for another client replacing the currently open page. It fetches the latest row and image URL. If the local client has unsaved edits, it filters out the old base image and merges the remaining local objects with the replacement scene; then it applies the new scene and version. Local non-base edits remain dirty and are saved again.
- Existing `persistDocument`, `syncCanvasDiff`, `publishLocalOperation`, and `applyRemoteOperation` continue to provide object-level collaboration and full-scene optimistic saves. The new rotation event uses this existing pathway rather than inventing a separate rotation protocol.

## Page Lifecycle And UI

### `src/features/editor/components/EditorWorkspace.tsx`

#### New refs and helper functions

- `rootPageDocumentIdRef`: remembers which cloud document represents the first/root page (local page ID `null`).
- `pageDocumentPromisesRef`: maps a local numeric page ID to an in-flight cloud-document creation Promise. This deduplicates concurrent requests when a page is selected and uploaded before its create request finishes.
- `pageActivationQueueRef`: serializes page activation transactions.
- `ensurePageDocument(pageId, name)`: returns the page's existing `documentId` if set, otherwise reuses or starts a create Promise and stores the resulting ID back on the local page. On failure it clears the failed Promise so a retry can create the page and reports the failure.
- `activatePage(pageId)`: queues the whole action: flush outgoing cloud edits, ask the page controller to switch local snapshots, stop if the local switch failed, resolve the selected page document ID, and open that document without a second flush. Every page-navigation entry point should use this function.

#### Page creation and duplication

- `addPage()`: appends an empty local page and calls `ensurePageDocument` so the cloud page row belongs to the current workspace.
- `duplicatePage(sourcePageId)`: captures the source page snapshot and image, makes a local copy, then creates a cloud page seeded with that snapshot. The async `createDuplicateDocument` helper:
  - parses a copy of the serialized snapshot;
  - resolves every image source token with `resolveImageSourceToken`;
  - finds the base image by `BASE_IMAGE_PROPERTY`;
  - fetches that image and wraps its bytes in a new `File` so the duplicate gets its own original-image storage path;
  - passes the scene/file to `createPageDocument`;
  - reports if the cloud duplicate cannot be created while retaining the local duplicate.
- `nextPageIdRef` (already used by the editor and retained here) allocates numeric IDs for local pages; `documentId` is the separate cloud ID stored on each `AddedEditorPage`.

#### Upload and drop behavior

- `uploadPageImage(pageId, file)`: continues validating image MIME type and size, reads a local preview, activates the target page, obtains its page document ID, and passes that ID to `tools.uploadFile`. The replacement path then updates that row rather than creating another page.
- `handlePageDrop` and `handleFirstPageDrop`: route dropped image data through the active page and its page ID. The old guards that rejected adding an image to a page that already had one have been removed; adding another image means replacing the current page image.
- `handleWorkspaceDrop`: now delegates to the normal drop handler. It no longer blocks image drops merely because the active page already has an image.
- Workspace card handlers: open the first page document, set it as the root page, and populate local added-page entries from the workspace's remaining page references.
- Page strip click handlers and the registered page action use `activatePage`, not the local snapshot selector alone.

### `src/features/editor/components/UploadLanding.tsx`

- `libraryItems` now has type `CanvasWorkspaceLibraryItem[]`, rather than the flat page type.
- `matchingItems` searches the workspace name and first-page name.
- `onOpenDocument` accepts the first page document ID plus optional parent workspace ID.
- Workspace cards display the parent workspace name, first page name, thumbnail, and workspace update date; clicking opens the first page document. The “Workspace” count is now based on parents, not child page rows.
- Empty/loading/search text refers to workspaces, because that screen represents parents.
- The current diff also changes the existing logo markup to use the imported logo asset and brand-name markup. This is a visual header change, separate from collaboration behavior.

### `src/features/editor/components/panels/UploadPanel.tsx`

- Page selection now calls `pages.activate(pageId)`. Previously it called `pages.select`, which changed the local canvas snapshot but bypassed cloud document binding and room switching.

### `src/features/editor/hooks/useEditorPagesController.ts`

- `select(pageId)` now returns `Promise<boolean>`: `false` if a switch is already underway, the canvas is unavailable, the page ID is invalid, or restoration fails; `true` after the requested snapshot is restored. This allows collaboration activation to stop rather than binding a remote page ID after a failed local switch.
- `activate(pageId)` routes through the registered editor action when the workspace component has registered one. Without that registration, it falls back to local `select`. This keeps the controller usable in contexts without the full collaboration UI.
- Existing refs `itemsRef`, `activeIdRef`, and `pageOrderRef` still mirror React state for async callbacks. Existing `saveActivePage`, `getPersistedState`, and `restorePersistedState` continue handling browser-local snapshots/order; cloud documents are separate page records.

### `src/features/editor/hooks/useImageUpload.ts`

- The returned `uploadFile` function gains an optional `documentId` argument after `file` and progress callback.
- After loading/replacing the canvas image, it invokes `onUploadedImage(file, documentId)`. This passes page identity from the UI through the upload flow to the collaboration service.

### `src/features/editor/model/types.ts`

- `AddedEditorPage.documentId?`: cloud identity for this local page.
- `AddedPageActions.select`: registered callback for collaboration-aware page activation.
- `EditorContextValue.pages.activate`: public API the Upload panel can call to select a page through the full workflow.
- `EditorContextValue.pages.select`: now returns `Promise<boolean>` to indicate whether local switching completed.
- `EditorContextValue.tools.uploadFile` and `UseImageUploadOptions.onUploadedImage`: carry the optional document ID through upload.

## Realtime Replacement Notification

### `src/features/editor/collaboration/canvasRealtimeService.ts`

- `CanvasDocumentReplacement` is the message shape (`documentId`, `clientId`).
- `notifyCanvasDocumentReplaced(socket, message)` emits `document:replaced` from the client that just updated a page.

### `backend/socket/socketHandlers.js`

- The new `document:replaced` handler verifies the event's document and client IDs match the socket's current joined room and that the document ID is valid.
- It forwards only `{ documentId }` to the other sockets in that room. It does not forward the event back to the sender or to clients editing another page.

## 3D Rotation Collaboration

### `src/features/editor/operations/EditableThreeDShape.ts`

- `ThreeDRotationTarget.finishRotationDrag` now returns a boolean indicating whether rotation changed.
- The shared `createThreeDRotationControl` calls `finishRotationDrag()` on mouse-up. If it returns `true`, it fires Fabric's `object:modified` event with the target object. Existing history and collaboration listeners already observe that event.
- `EditableThreeDShape.rotationChanged` is reset on drag start, set when `updateRotationDrag` applies a non-zero drag, read/reset by `finishRotationDrag`, and used to suppress empty click events.

### `src/features/editor/operations/EditableThreeDEmoji.ts`

- `EditableThreeDEmoji.rotationChanged` follows the same lifecycle for emoji rotations: reset on start, set when a drag changes rotation, and returned/reset on finish.
- The shared rotation control therefore works for both editable 3D shapes and 3D emojis.

## Tests And Commands

- `src/features/editor/collaboration/pageDocumentState.test.mjs`: checks that a duplicated scene preserves normal object properties, gives the base image the new page ID, gives other objects fresh IDs, removes old collaboration clocks, and does not mutate the source scene.
- `src/features/editor/operations/EditableThreeDShape.test.mjs`: checks that a changed rotation emits exactly one `object:modified` and a no-movement interaction emits none.
- `backend/socket/socketHandlers.test.js`: adds coverage that `document:replaced` reaches another client in the same page room but not a client in another room.
- `package.json` adds `test:editor`, which runs the two editor tests using Node's experimental TypeScript stripping.

Run checks:

```sh
npm run test:editor
npm run test:collab
npm run build
```

The tests exercise the pure page-scene helper, the Fabric rotation event handler, and relay room isolation. They do not launch two full browser clients connected to a live Supabase project.

## Caveats And Remaining Boundaries

- The database migration's broad anonymous policies are prototype-only; add authentication and authorization before production.
- `replaceCanvasDocument` replaces the Storage object before the version-checked database row update. If the database update fails after the Storage overwrite, the old row may temporarily refer to new image bytes. A safer transactional design would upload a versioned new object and switch the row only after the database update succeeds, then delete the old object.
- `listCanvasWorkspaces` currently reads the workspace and document collections without pagination. It is suitable for the current small prototype but should be paginated as the data set grows.
- The first page is inferred from document creation order; there is no explicit page-order column in the database. Local drag ordering is stored in the browser draft and is not currently a shared, cross-client ordering record.
- Workspace page lists are populated when a workspace is opened/refreshed. A page added by another user while the workspace is already open is not pushed as a dedicated live page-list event.
- Realtime canvas operations and page-replacement notices depend on the Socket.IO relay running and both clients joining the same page document ID. Supabase stores page state; the relay distributes events but is not the permanent database.
- Node prints an experimental warning for `--experimental-strip-types`; this is expected for the current `test:editor` command on Node 22.
- A production build may continue to report the repository's existing large JavaScript chunk and ineffective dynamic-import warnings.
