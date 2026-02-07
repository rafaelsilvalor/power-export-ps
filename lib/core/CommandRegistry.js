/**
 * CommandRegistry
 * Central hub for registering and executing application commands.
 * Follows the Open/Closed principle: new commands can be added without modifying this class.
 */
class CommandRegistry {
    constructor() {
        this.commands = new Map();
    }

    /**
     * Register a command with a unique ID.
     * @param {string} id - Unique identifier for the command.
     * @param {Object} command - Command object implementing execute(context).
     */
    register(id, command) {
        if (typeof command.execute !== 'function') {
            throw new Error(`Command ${id} must implement an execute method.`);
        }
        this.commands.set(id, command);
    }

    /**
     * Execute a registered command.
     * @param {string} id - The command ID to execute.
     * @param {Object} context - Data passed to the command (e.g., config, rootEntry).
     */
    async execute(id, context) {
        const command = this.commands.get(id);
        if (!command) {
            console.warn(`Command ${id} not found.`);
            return;
        }

        try {
            await command.execute(context);
        } catch (error) {
            console.error(`Error executing command ${id}:`, error);
            // Optionally rethrow or handle global error reporting here
        }
    }
}

module.exports = CommandRegistry;
