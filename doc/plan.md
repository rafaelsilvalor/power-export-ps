Here is the technical design and documentation for the **Production Workflow Manager** UXP plugin.

### 1. Research Validation

**Design Decisions vs. Adobe Documentation:**
*   **Manifest V5:** The design mandates `manifestVersion: 5` to ensure compatibility with modern Photoshop versions (23.3+) and strict permission handling.
*   **File System Access:** The requirement for a user-selected "Root Directory" necessitates the `localFileSystem: "request"` permission in the manifest. This allows the plugin to invoke a folder picker and obtain a `FileSystemProvider` entry.
*   **Persistent Access:** To maintain the "Root Directory" across sessions (Session 1), we must utilize `createPersistentToken` and store the resulting token (e.g., in `localStorage`). This avoids prompting the user for permission every time they restart Photoshop.
*   **Saving Files:** The plugin will utilize the `document.saveAs` DOM API for PSD and JPG creation. This is asynchronous and returns a Promise, requiring `await` handling.
*   **Modal Execution:** All operations modifying the document (saving, adding versions, exporting) must be wrapped in `core.executeAsModal` to prevent state conflicts and ensure history suspension.

**Platform Limitations:**
*   **Sandboxing:** UXP does not allow arbitrary access to the entire hard drive strings. We cannot simply concatenate a path string like `C:/Root/Product/...`. We must navigate the file system object-by-object (Root Entry -> Product Folder Entry -> Project Folder Entry).
*   **Combined Preview (Stitching):** There is no native single-line API command to "Export All Artboards to One JPG." This feature requires an orchestration workaround: creating a temporary document, duplicating artboards into it, saving, and then closing the temporary document.

---

### 2. Plugin Objective
**Name:** ProductionFlow
**Goal:** To enforce a standardized directory structure and naming convention for high-volume Photoshop production, minimizing human error in file saving and versioning.

---

### 3. Plugin Architecture Overview

The plugin utilizes a **Vanilla JavaScript** approach with standard HTML/CSS for the UI, interfacing with the `photoshop` and `uxp` modules.

*   **Frontend:** HTML5/CSS3 grid layout handling the "Session" visualization.
*   **State Management:** `localStorage` is used to persist the `rootToken`, `productName`, `prefix`, and `separator` values between reloads.
*   **FileSystem Logic:** A helper class `FileManager` abstracts the complexity of traversing `Entry` objects to find or create the deep directory structure (`/product/project/editables`).
*   **Execution Context:** All major actions are encapsulated in `executeAsModal` scopes.

---

### 4. UXP Project Structure

```text
ProductionFlow/
├── manifest.json         # Configuration and Permissions
├── index.html            # UI Structure (Sessions 1-2)
├── styles.css            # UI Styling
├── index.js              # Event Listeners and UI Logic
└── lib/
    ├── fileSystem.js     # Directory traversal and creation logic
    └── workflow.js       # Save, Version, and Export logic
```

---

### 5. Manifest.json Explanation

We strictly adhere to Manifest v5. The critical component here is `requiredPermissions`, specifically `localFileSystem` set to `"request"` to allow the root folder selection.

```json
{
  "manifestVersion": 5,
  "id": "com.production.flow",
  "name": "ProductionFlow",
  "version": "1.0.0",
  "main": "index.html",
  "host": {
    "app": "PS",
    "minVersion": "23.3.0"
  },
  "entrypoints": [
    {
      "type": "panel",
      "id": "mainPanel",
      "label": { "default": "Production Workflow" }
    }
  ],
  "requiredPermissions": {
    "localFileSystem": "request"
  },
  "icons": [
    { "width": 24, "height": 24, "path": "icons/icon.png", "scale": }
  ]
}
```
*Ref:*

---

### 6. Workflow Data Flow

1.  **Initialization:** Plugin loads -> Checks `localStorage` for `rootToken`. If found, attempts to resolve it to a Folder Entry using `getEntryForPersistentToken`.
2.  **Session 1 (Config):** User inputs Product/Prefix/Name.
3.  **Path Generation:**
    *   `Project Folder Name` = `prefix + sep + product + sep + filename + sep + postfix`.
4.  **Save Action:**
    *   Resolve Root Entry.
    *   Get/Create `Product` folder.
    *   Get/Create `Project` folder (named dynamically).
    *   Get/Create `editables` folder.
    *   Generate PSD Name -> `saveAs.psd()`.
5.  **Export Combined:**
    *   Create `tempDoc`.
    *   Duplicate all visible artboards to `tempDoc`.
    *   Save `tempDoc` as `preview.jpg` in Project Root.
    *   Close `tempDoc`.

---

### 7. Core Implementation (Code Snippets)

#### A. Project Setup (Imports)
```javascript
// index.js
const { app, core } = require("photoshop");
const { localFileSystem: fs } = require("uxp").storage;
const { entrypoints } = require("uxp");

// State object to hold current configuration
let workflowState = {
    rootEntry: null,
    productName: "",
    prefix: "",
    separator: "_",
    fileName: "",
    postfix: ""
};
```
*Ref:*

#### B. Directory Selection (Persistent Token)
This function handles the "Select Root Directory" step. It stores a persistent token so the user doesn't have to re-select the folder after a restart.

```javascript
async function selectRootDirectory() {
    try {
        // 1. Prompt user for folder
        const folder = await fs.getFolder();
        if (!folder) return; // User cancelled

        // 2. Create Persistent Token
        const token = await fs.createPersistentToken(folder);
        localStorage.setItem("rootToken", token);

        // 3. Update State
        workflowState.rootEntry = folder;
        document.getElementById("rootPathDisplay").innerHTML = folder.nativePath;
        
    } catch (err) {
        console.error("Failed to select root:", err);
    }
}

// On Plugin Load: Restore session
async function restoreSession() {
    const token = localStorage.getItem("rootToken");
    if (token) {
        try {
            workflowState.rootEntry = await fs.getEntryForPersistentToken(token);
            // Update UI...
        } catch (e) {
            console.warn("Token expired or moved:", e);
        }
    }
}
```
*Ref:*

#### C. Directory Structure Creation
UXP requires traversing one level at a time. We cannot create `/product/project/editables` in one call. We need a helper to ensure existence.

```javascript
/**
 * Ensures a subfolder exists within a parent entry.
 * @param {FolderEntry} parent 
 * @param {String} folderName 
 * @returns {Promise<FolderEntry>}
 */
async function ensureFolder(parent, folderName) {
    try {
        // Attempt to create. If it exists, getEntryWithUrl/createEntry logic 
        // implies we should check existence or use getEntry first.
        // Best practice: Try getEntry, if fail, createEntry.
        const entries = await parent.getEntries();
        const existing = entries.find(e => e.name === folderName && e.isFolder);
        
        if (existing) return existing;
        
        return await parent.createFolder(folderName);
    } catch (err) {
        console.error(`Error ensuring folder ${folderName}:`, err);
        throw err;
    }
}

async function buildDirectoryTree() {
    // 1. Root -> Product
    const productFolder = await ensureFolder(workflowState.rootEntry, workflowState.productName);
    
    // 2. Generate Project Name (Naming Rule)
    // Rule: prefix + separator + product + separator + fileName + separator + postfix
    const parts = [
        workflowState.prefix,
        workflowState.productName,
        workflowState.fileName,
        workflowState.postfix
    ].filter(p => p && p.length > 0); // Omit undefined/empty
    
    const projectName = parts.join(workflowState.separator);
    
    // 3. Product -> Project
    const projectFolder = await ensureFolder(productFolder, projectName);
    
    // 4. Create sub-directories
    const editables = await ensureFolder(projectFolder, "editables");
    const history = await ensureFolder(projectFolder, "history");
    
    return { projectFolder, editables, history, projectName };
}
```
*Ref:*

#### D. Saving the PSD (Core Feature)
Uses `executeAsModal` to safely interact with the DOM and File I/O.

```javascript
async function saveMainPSD() {
    await core.executeAsModal(async (executionContext) => {
        const doc = app.activeDocument;
        if (!doc) return;

        // 1. Build structure
        const structure = await buildDirectoryTree();
        
        // 2. Define File Name
        const psdName = `${structure.projectName}.psd`;
        
        // 3. Create File Entry (overwrite: true to update main editable)
        const fileEntry = await structure.editables.createFile(psdName, { overwrite: true });
        
        // 4. Save
        // document.saveAs.psd is available in modern UXP DOM
        await doc.saveAs.psd(fileEntry);
        
        // Update History State Name
        executionContext.reportProgress({ commandName: "Saving Main PSD" });
    }, { commandName: "Save Workflow PSD" });
}
```
*Ref:*

#### E. Version Control Logic
Scans the `/history` folder to find the next incremental suffix.

```javascript
async function saveVersion() {
    await core.executeAsModal(async () => {
        const doc = app.activeDocument;
        const structure = await buildDirectoryTree();
        
        // 1. Scan history folder for existing versions
        const entries = await structure.history.getEntries();
        
        // Regex to find "-01", "-02" patterns at end of file name
        // Pattern: projectName + "-(\d+)" + ".psd"
        let maxVersion = 0;
        const baseName = structure.projectName;
        
        entries.forEach(entry => {
            if (entry.isFile && entry.name.startsWith(baseName)) {
                // Extract suffix
                const match = entry.name.match(/-(\d+)\.psd$/);
                if (match) {
                    const v = parseInt(match, 10);
                    if (v > maxVersion) maxVersion = v;
                }
            }
        });
        
        // 2. Increment
        const nextVersion = maxVersion + 1;
        const suffix = nextVersion.toString().padStart(2, '0'); // "01", "02"
        const versionFileName = `${baseName}-${suffix}.psd`;
        
        // 3. Save Copy
        const fileEntry = await structure.history.createFile(versionFileName, { overwrite: true });
        
        // Using saveAs with asCopy: true if supported, or standard saveAs 
        // Note: saveAs switches active doc to new file. 
        // To keep working on 'editables', we should technically save, then save back, 
        // OR duplicate document, save duplicate, close duplicate.
        // For simple versioning, switching context is often acceptable, 
        // but let's assume we want to stay in 'editables'.
        
        // Strategy: Save a copy using createDocument/Duplicate approach usually safer 
        // but strictly for PSD, we can use the DOM. 
        // To avoid changing the active document context to the history file:
        await doc.saveAs.psd(fileEntry); 
        
        // Re-save to Editables to ensure we are back in the "Main" file
        const editableEntry = await structure.editables.createFile(`${baseName}.psd`, { overwrite: true });
        await doc.saveAs.psd(editableEntry);
        
    }, { commandName: "Save Version" });
}
```
*Ref:*

#### F. Export Combined Preview (Artboards)
This implements the workaround for stitching artboards by duplicating them into a temporary document.

```javascript
async function exportCombinedPreview() {
    await core.executeAsModal(async () => {
        const sourceDoc = app.activeDocument;
        const structure = await buildDirectoryTree();
        
        // 1. Identify Artboards
        const visibleArtboards = sourceDoc.layers.filter(l => l.kind === "group" && l.visible /* Check if artboard specific property exists in older DOM or rely on group */);
        // Note: In strict UXP DOM, use doc.artboards (Source)
        const artboards = sourceDoc.artboards; // Source
        
        if (artboards.length === 0) return;

        // 2. Create Temp Document
        // We calculate size or just make it big and trim later
        const tempDoc = await app.createDocument({ width: 5000, height: 5000, resolution: sourceDoc.resolution, fill: "transparent" });
        
        // 3. Duplicate Artboards to Temp Doc
        // Reference allows duplicating layers to target document
        await sourceDoc.duplicateLayers(artboards, tempDoc);
        
        // 4. Trim Temp Doc to fit content
        await tempDoc.trim(require("photoshop").constants.TrimType.TRANSPARENT);
        
        // 5. Save as JPG
        const previewFile = await structure.projectFolder.createFile("preview.jpg", { overwrite: true });
        await tempDoc.saveAs.jpg(previewFile, { quality: 12 }, true);
        
        // 6. Close Temp Doc
        await tempDoc.closeWithoutSaving();
        
    }, { commandName: "Export Preview" });
}
```
*Ref:*

---

### 8. Known UXP Limitations and Best Practices

1.  **Dialog Blockers:** If you do not use `executeAsModal`, file operations that trigger internal Photoshop states will fail or hang. Always wrap logic in this function.
2.  **File System Sandboxing:** You cannot read/write outside the folder returned by the picker. You cannot manipulate paths as strings (e.g., string concatenation of `C:\`) to access files; you must use the `Entry` objects.
3.  **JPG Quality:** The DOM API `saveAs.jpg` accepts quality 0-12. This maps to the standard Photoshop save options.
4.  **Artboard Stitching:** There is no direct "Save All Artboards as One Image" API. The method of duplicating to a temporary document (Snippet F) is the most reliable way to preserve vector data and effects before rasterization.
5.  **Persistent Tokens:** Tokens can become invalid if the user moves the target folder in their OS. Always wrap `getEntryForPersistentToken` in a `try/catch` block and prompt the user to re-select if it fails.