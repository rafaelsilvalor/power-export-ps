const { app, core } = require("photoshop");
const { buildDirectoryTree } = require("../fileSystem");

/**
 * Command to save the main PSD file.
 */
class SaveMainCommand {
    async execute(context) {
        const { rootEntry, config } = context;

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

        }, { commandName: "Save Workflow PSD" });
    }
}

module.exports = SaveMainCommand;
