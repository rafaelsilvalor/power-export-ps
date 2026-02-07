const { localFileSystem: fs } = require("uxp").storage;

/**
 * Ensures a subfolder exists within a parent entry.
 * @param {FolderEntry} parent 
 * @param {String} folderName 
 * @returns {Promise<FolderEntry>}
 */
async function ensureFolder(parent, folderName) {
    if (!parent) throw new Error("Parent folder is null");
    
    try {
        const entries = await parent.getEntries();
        const existing = entries.find(e => e.name === folderName && e.isFolder);
        
        if (existing) return existing;
        
        return await parent.createFolder(folderName);
    } catch (err) {
        console.error(`Error ensuring folder ${folderName}:`, err);
        throw err;
    }
}

/**
 * Constructs the full directory tree for a project.
 * @param {FolderEntry} rootEntry 
 * @param {Object} config { productName, prefix, fileName, separator, postfix }
 * @returns {Promise<Object>} { projectFolder, editables, history, projectName }
 */
async function buildDirectoryTree(rootEntry, config) {
    if (!rootEntry) throw new Error("No root directory selected.");
    if (!config.productName) throw new Error("Product Name is required.");

    // 1. Root -> Product
    const productFolder = await ensureFolder(rootEntry, config.productName);
    
    // 2. Project Name Rule
    // Rule: prefix + separator + product + separator + fileName [+ separator + postfix]
    // Filter out empty parts
    const parts = [
        config.prefix,
        config.productName,
        config.fileName,
        config.postfix
    ].filter(p => p && p.trim().length > 0);
    
    // If no parts, fallback or error? Assuming at least Product Name and File Name are usually present.
    // If filename is empty, maybe just product? logic wrapper handles this.
    
    const projectName = parts.join(config.separator || "_");
    
    // 3. Product -> Project
    const projectFolder = await ensureFolder(productFolder, projectName);
    
    // 4. Sub-directories
    const editables = await ensureFolder(projectFolder, "editables");
    const history = await ensureFolder(projectFolder, "history");
    
    return { projectFolder, editables, history, projectName }; // Returns entries and resolved name
}

module.exports = {
    ensureFolder,
    buildDirectoryTree
};
