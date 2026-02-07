const { localFileSystem: fs } = require("uxp").storage;
const { app, core } = require("photoshop");

// Command Pattern Imports
const CommandRegistry = require("./lib/core/CommandRegistry");
const SaveMainCommand = require("./lib/commands/SaveMainCommand");
const SaveVersionCommand = require("./lib/commands/SaveVersionCommand");
const ExportPreviewCommand = require("./lib/commands/ExportPreviewCommand");

// Initialize Registry
const commandRegistry = new CommandRegistry();
commandRegistry.register("save-main", new SaveMainCommand());
commandRegistry.register("save-version", new SaveVersionCommand());
commandRegistry.register("export-preview", new ExportPreviewCommand());

// State
let workflowState = {
    rootEntry: null,
    productName: "",
    prefix: "",
    separator: "_",
    fileName: "",
    postfix: ""
};

// Elements
const el = {
    rootStatus: document.getElementById("root-status"),
    rootPathDisplay: document.getElementById("rootPathDisplay"),
    btnSelectRoot: document.getElementById("btnSelectRoot"),

    productName: document.getElementById("productName"),
    prefix: document.getElementById("prefix"),
    fileName: document.getElementById("fileName"),
    postfix: document.getElementById("postfix"),
    separator: document.getElementById("separator"),

    previewPath: document.getElementById("previewPath"),

    btnSaveMain: document.getElementById("btnSaveMain"),
    btnSaveVersion: document.getElementById("btnSaveVersion"),
    btnExport: document.getElementById("btnExport"),

    configSection: document.getElementById("config-section"),
    actionsSection: document.getElementById("actions-section"),

    console: document.getElementById("console-log")
};

// --- Helpers ---

function log(msg) {
    el.console.textContent = `> ${msg}`;
    console.log(msg);
}

function updateUI() {
    // Enable/Disable Actions based on Root + Product Name
    const ready = workflowState.rootEntry && workflowState.productName.length > 0;

    if (ready) {
        el.actionsSection.classList.remove("disabled");
        el.rootStatus.textContent = "Ready";
        el.rootStatus.style.color = "var(--accent-primary)";
    } else {
        el.actionsSection.classList.add("disabled");
        el.rootStatus.textContent = "Waiting for Root & Product...";
        el.rootStatus.style.color = "var(--accent-secondary)";
    }

    // Update Preview
    const p = workflowState;
    const parts = [p.prefix, p.productName, p.fileName, p.postfix].filter(x => x);
    const projName = parts.join(p.separator);

    if (workflowState.rootEntry) {
        el.previewPath.textContent = `/${p.productName}/${projName}/editables/${projName}.psd`;
    } else {
        el.previewPath.textContent = "Select Root Directory first...";
    }
}

function validateConfig() {
    if (!workflowState.rootEntry) {
        log("Error: No root directory selected.");
        return false;
    }
    if (!el.productName.value.trim()) {
        log("Error: Product Name is required.");
        return false;
    }
    return true;
}

// --- Event Handlers ---

// Input Linking
function linkInput(element, stateKey) {
    element.addEventListener("input", (e) => {
        workflowState[stateKey] = e.target.value;
        localStorage.setItem(stateKey, e.target.value); // Persist simple values
        updateUI();
    });

    // Restore
    const saved = localStorage.getItem(stateKey);
    if (saved) {
        element.value = saved;
        workflowState[stateKey] = saved;
    }
}

// Root Directory Selection
async function handleRootScan() {
    try {
        const folder = await fs.getFolder();
        if (!folder) return;

        const token = await fs.createPersistentToken(folder);
        localStorage.setItem("rootToken", token);

        workflowState.rootEntry = folder;
        el.rootPathDisplay.textContent = folder.nativePath;
        log(`Root selected: ${folder.name}`);
        updateUI();
    } catch (err) {
        log(`Error selecting root: ${err.message}`);
    }
}

async function restoreRoot() {
    const token = localStorage.getItem("rootToken");
    if (!token) return;

    try {
        const folder = await fs.getEntryForPersistentToken(token);
        if (folder) {
            workflowState.rootEntry = folder;
            el.rootPathDisplay.textContent = folder.nativePath;
            log(`Session restored: ${folder.name}`);
        }
    } catch (err) {
        log("Root token expired or invalid.");
        localStorage.removeItem("rootToken");
    }
    updateUI();
}

/**
 * Execute a command via the registry with the current context.
 * @param {string} commandId 
 */
async function executeCommand(commandId) {
    if (!validateConfig()) return;

    const context = {
        rootEntry: workflowState.rootEntry,
        config: {
            productName: el.productName.value.trim(),
            prefix: el.prefix.value.trim(),
            fileName: el.fileName.value.trim(),
            postfix: el.postfix.value.trim(),
            separator: el.separator.value
        },
        app,
        core
    };

    try {
        await commandRegistry.execute(commandId, context);
        log(`Success: ${commandId}`);
    } catch (err) {
        log(`Error executing ${commandId}: ${err.message}`);
    }
}


// --- Initialization ---

async function init() {
    log("Initializing ProductionFlow...");

    // Bind Inputs
    linkInput(el.productName, "productName");
    linkInput(el.prefix, "prefix");
    linkInput(el.fileName, "fileName");
    linkInput(el.postfix, "postfix");
    linkInput(el.separator, "separator");

    // Bind Buttons
    el.btnSelectRoot.addEventListener("click", handleRootScan);

    el.btnSaveMain.addEventListener("click", () => executeCommand("save-main"));
    el.btnSaveVersion.addEventListener("click", () => executeCommand("save-version"));
    el.btnExport.addEventListener("click", () => executeCommand("export-preview"));

    // Restore Session
    await restoreRoot();
    updateUI();
}

// Start
init();
