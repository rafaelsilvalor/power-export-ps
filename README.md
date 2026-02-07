# ProductionFlow UXP Plugin

**ProductionFlow** is an Adobe Photoshop UXP plugin designed to streamline high-volume production workflows. It enforces standardized naming conventions, directory structures, and provides quick tools for versioning and exporting previews.

## Features

-   **Directory Management:** Automatically builds project structures (`Root/Product/Project/editables` & `history`).
-   **Standardized Naming:** Generates paths based on Product, Prefix, File Name, and Postfix.
-   **One-Click Actions:**
    -   `Save Main PSD`: Saves the working file to the `editables` folder.
    -   `Save Version`: Saves an incremental backup to the `history` folder.
    -   `Export Preview`: Generates a flattened, trimmed JPG preview of the document.
-   **Responsive UI:** Resizable panel with a technical/industrial aesthetic.
-   **Extensible Architecture:** Built using a Command Pattern registry for easy feature addition.

## Project Structure

```
power-export-ps/
├── index.html              # Main UI structure
├── styles.css              # Industrial theme & layout
├── index.js                # UI Logic & Event Binding
├── manifest.json           # UXP Manifest (Permissions, Entrypoints)
└── lib/
    ├── fileSystem.js       # Directory scanning & creation logic
    ├── core/
    │   └── CommandRegistry.js # Command Pattern Hub
    └── commands/
        ├── SaveMainCommand.js
        ├── SaveVersionCommand.js
        └── ExportPreviewCommand.js
```

## Setup & Development

1.  **Prerequisites:** Adobe Photoshop 2024+, Adobe UXP Developer Tool.
2.  **Installation:**
    -   Clone this repository.
    -   Open UXP Developer Tool.
    -   Click "Add Plugin" and select `manifest.json`.
3.  **Permissions:** The plugin requires `localFileSystem: "request"` permissions to create and manage files on your disk.

## Architecture

Refactored to use a **Command Registry** pattern:

-   **Registry:** `lib/core/CommandRegistry.js` manages all actions.
-   **Extensibility:** New features are added as separate files in `lib/commands/` and registered in `index.js`.
-   **UI Decoupling:** The UI only triggers command IDs; it knows nothing about the implementation details.

## Recent Updates

-   **v1.0.0:** Initial Release.
-   **Refactor:** Migrated to Copy/Paste Command Pattern.
-   **Fix:** Export Preview now correctly trims transparency.
-   **UI:** Added Postfix field and improved responsiveness.
