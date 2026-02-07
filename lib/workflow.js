const { app, core, constants } = require("photoshop");
const { buildDirectoryTree } = require("./fileSystem");

/**
 * Saves the current document as the "Main" PSD in the editables folder.
 * @param {FolderEntry} rootEntry 
 * @param {Object} config 
 */
async function saveMainPSD(rootEntry, config) {
    await core.executeAsModal(async (executionContext) => {
        const doc = app.activeDocument;
        if (!doc) {
            await app.showAlert("No active document.");
            return;
        }

        executionContext.reportProgress({ commandName: "Building Directories..." });

        // 1. Build structure
        const structure = await buildDirectoryTree(rootEntry, config);

        // 2. Define File Name
        const psdName = `${structure.projectName}.psd`;

        // 3. Create File Entry (overwrite: true)
        const fileEntry = await structure.editables.createFile(psdName, { overwrite: true });

        // 4. Save
        executionContext.reportProgress({ commandName: "Saving PSD..." });
        await doc.saveAs.psd(fileEntry);

        // Notify
        // console.log("Saved Main PSD:", fileEntry.nativePath);
    }, { commandName: "Save Workflow PSD" });
}

/**
 * Saves a versioned copy in the history folder.
 * @param {FolderEntry} rootEntry 
 * @param {Object} config 
 */
async function saveVersion(rootEntry, config) {
    await core.executeAsModal(async (executionContext) => {
        const doc = app.activeDocument;
        if (!doc) return; // Silent fail or alert handled by caller

        executionContext.reportProgress({ commandName: "Scanning History..." });
        const structure = await buildDirectoryTree(rootEntry, config);

        // 1. Scan history
        const entries = await structure.history.getEntries();

        let maxVersion = 0;
        const baseName = structure.projectName;
        const regex = new RegExp(`^${baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)\\.psd$`);

        entries.forEach(entry => {
            if (entry.isFile) {
                const match = entry.name.match(regex);
                if (match) {
                    const v = parseInt(match[1], 10);
                    if (v > maxVersion) maxVersion = v;
                }
            }
        });

        // 2. Increment
        const nextVersion = maxVersion + 1;
        const suffix = nextVersion.toString().padStart(2, '0');
        const versionFileName = `${baseName}-${suffix}.psd`;

        // 3. Save Copy
        executionContext.reportProgress({ commandName: `Saving Version ${suffix}...` });
        const fileEntry = await structure.history.createFile(versionFileName, { overwrite: true });

        // Save as copy to avoid switching context effectively
        // Note: saveAs changes active document to the new file.
        // Strategy: Save Version -> Then Re-Save Main to restore context?
        // Or duplicate -> save -> close?
        // Duplicate is safer for "Save Copy" semantics if we want to keep working on Main.

        // WE WILL USE DUPLICATE STRATEGY for smoother UX
        const dup = await doc.duplicate();
        try {
            await dup.saveAs.psd(fileEntry);
            await dup.closeWithoutSaving();
        } catch (e) {
            console.error(e);
        }

    }, { commandName: "Save Version" });
}

/**
 * Exports all artboards (stitched) to a single JPG preview.
 * @param {FolderEntry} rootEntry 
 * @param {Object} config 
 */
async function exportCombinedPreview(rootEntry, config) {
    await core.executeAsModal(async (executionContext) => {
        const sourceDoc = app.activeDocument;
        if (!sourceDoc) return;

        executionContext.reportProgress({ commandName: "Creating Preview..." });
        const structure = await buildDirectoryTree(rootEntry, config);

        // 1. Duplicate the entire document
        // This preserves appearance and handles artboards by rasterizing the view when flattened.
        const previewDoc = await sourceDoc.duplicate();

        try {
            // 2. Merge Visible & Trim
            await previewDoc.mergeVisibleLayers();
            await previewDoc.trim(constants.TrimType.TRANSPARENT);

            // 3. Save JPG
            const previewName = "preview.jpg";
            const previewFile = await structure.projectFolder.createFile(previewName, { overwrite: true });

            executionContext.reportProgress({ commandName: "Saving JPG..." });
            await previewDoc.saveAs.jpg(previewFile, { quality: 12 }, true);

        } catch (err) {
            console.error("Export Preview Failed", err);
            await app.showAlert(`Export Failed: ${err.message}`);
        } finally {
            // 4. Close Temp Doc
            await previewDoc.closeWithoutSaving();
        }

    }, { commandName: "Export Preview" });
}

module.exports = {
    saveMainPSD,
    saveVersion,
    exportCombinedPreview
};
