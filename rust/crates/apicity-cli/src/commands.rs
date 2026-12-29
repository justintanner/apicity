//! Every built-in command the dispatcher answers, in the order usage prints
//! them. A first word that is neither one of these nor a provider is
//! `not_found`.

/// One built-in and the line usage prints for it.
#[derive(Debug, Clone, Copy)]
pub struct BuiltinCommand {
    pub name: &'static str,
    pub summary: &'static str,
}

pub const BUILTIN_COMMANDS: &[BuiltinCommand] = &[
    BuiltinCommand {
        name: "commands",
        summary: "List every endpoint, or one provider's with --provider.",
    },
    BuiltinCommand {
        name: "describe",
        summary: "Show one endpoint's schema, example and call shape.",
    },
    BuiltinCommand {
        name: "providers",
        summary: "List providers, their env vars and status.",
    },
    BuiltinCommand {
        name: "frontier",
        summary: "Rank image, video, speech and music models and their prices.",
    },
    BuiltinCommand {
        name: "skill",
        summary: "Print the agent skill this CLI ships.",
    },
    BuiltinCommand {
        name: "skill install",
        summary: "Install that skill into ~/.agents/skills/apicity.",
    },
    BuiltinCommand {
        name: "setup",
        summary: "Install the skill and connect the agents on this host.",
    },
    BuiltinCommand {
        name: "setup claude",
        summary: "Install the skill and the Claude Code plugin.",
    },
    BuiltinCommand {
        name: "setup codex",
        summary: "Install the skill Codex reads.",
    },
    BuiltinCommand {
        name: "setup agents",
        summary: "Install the skill; connect an agent when one is unambiguous.",
    },
    BuiltinCommand {
        name: "setup 1password",
        summary: "Save a 1Password vault and token to the CLI's env file.",
    },
    BuiltinCommand {
        name: "har",
        summary: "List, inspect and scrub captured API calls.",
    },
    BuiltinCommand {
        name: "doctor",
        summary: "Check this host's apicity install, row by row.",
    },
    BuiltinCommand {
        name: "help",
        summary: "Print this message.",
    },
    BuiltinCommand {
        name: "version",
        summary: "Print the @apicity/cli version.",
    },
];
