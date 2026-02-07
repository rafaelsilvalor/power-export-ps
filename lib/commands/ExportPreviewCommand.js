const { app, core, constants } = require("photoshop");
const { buildDirectoryTree } = require("../fileSystem");

/**
 * Command to export the combined preview.
 */
class ExportPreviewCommand {
    async execute(context) {
        const { rootEntry, config } = context;

        await core.executeAsModal(async (executionContext) => {
            const sourceDoc = app.activeDocument;
            if (!sourceDoc) return;

            executionContext.reportProgress({ commandName: "Creating Preview..." });
            const structure = await buildDirectoryTree(rootEntry, config);

            // 1. Duplicate the entire document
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
}

module.exports = ExportPreviewCommand;
