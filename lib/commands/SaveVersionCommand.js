const { app, core } = require("photoshop");
const { buildDirectoryTree } = require("../fileSystem");

/**
 * Command to save a versioned copy of the PSD.
 */
class SaveVersionCommand {
    async execute(context) {
        const { rootEntry, config } = context;

        await core.executeAsModal(async (executionContext) => {
            const doc = app.activeDocument;
            if (!doc) return;

            executionContext.reportProgress({ commandName: "Scanning History..." });
            const structure = await buildDirectoryTree(rootEntry, config);

            // 1. Scan history
            const entries = await structure.history.getEntries();

            let maxVersion = 0;
            const baseName = structure.projectName;
            // Escape regex characters in baseName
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

            // 4. Duplicate strategy for safer save-as-copy
            const dup = await doc.duplicate();
            try {
                await dup.saveAs.psd(fileEntry);
                await dup.closeWithoutSaving();
            } catch (e) {
                console.error(e);
            }

        }, { commandName: "Save Version" });
    }
}

module.exports = SaveVersionCommand;
