#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Helper function to execute Alloy code
function executeAlloy(code: string): { success: boolean; result: any } {
  try {
    // Write code to temporary file
    const tempFile = join(tmpdir(), `alloy-${randomBytes(8).toString('hex')}.als`);
    writeFileSync(tempFile, code);

    // Execute alloy-lang from node_modules
    const alloyBin = join(__dirname, "..", "node_modules", ".bin", "alloy-lang");
    const result = spawnSync(alloyBin, ["exec", "-o", "-", "-t", "json", tempFile], {
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    });

    // Clean up temp file
    try {
      unlinkSync(tempFile);
    } catch {}

    if (result.error) {
      return {
        success: false,
        result: { error: `Failed to execute: ${result.error.message}` }
      };
    }

    if (result.stderr) {
      return {
        success: false,
        result: { error: result.stderr }
      };
    }

    if (result.stdout) {
      try {
        return {
          success: true,
          result: JSON.parse(result.stdout)
        };
      } catch {
        return {
          success: true,
          result: { raw: result.stdout }
        };
      }
    }

    return {
      success: false,
      result: { error: "No output from Alloy" }
    };
  } catch (error) {
    return {
      success: false,
      result: { error: error instanceof Error ? error.message : String(error) }
    };
  }
}

// Create MCP server
const server = new McpServer({
  name: "mcp-server-alloy",
  version: "1.0.0"
});

// Tool: Execute Alloy code
server.tool(
  "execute_alloy",
  "Execute Alloy modeling language code and return structured JSON results",
  {
    code: z.string().describe("The Alloy modeling language code to execute"),
  },
  async ({ code }) => {
    const { success, result } = executeAlloy(code);

    if (!success || result.error) {
      return {
        content: [
          {
            type: "text",
            text: `Error executing Alloy code: ${result.error || JSON.stringify(result)}`
          }
        ],
        isError: true
      };
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  }
);

// Prompt: Help create Alloy models
server.prompt(
  "create_alloy_model",
  "Generate an Alloy model based on a system description",
  {
    description: z.string().describe("Description of the system to model"),
  },
  ({ description }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Create an Alloy model for the following system:\n\n${description}\n\nPlease include:\n1. Signature definitions\n2. Facts or predicates as needed\n3. A run or check command to verify the model`
        }
      }
    ]
  })
);

// Resource: Alloy documentation
server.resource(
  "alloy-docs",
  "alloy://docs",
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: `# Alloy Language Documentation

Alloy is a declarative modeling language for software design.

## Basic Syntax

### Signatures (sig)
Define types/sets:
\`\`\`
sig Person {
  friends: set Person
}
\`\`\`

### Facts
State constraints that must always hold:
\`\`\`
fact {
  all p: Person | p not in p.friends  // no self-friendship
}
\`\`\`

### Predicates
Define reusable constraints:
\`\`\`
pred connected(p1, p2: Person) {
  p2 in p1.friends or p1 in p2.friends
}
\`\`\`

### Run and Check
- \`run {}\` finds instances satisfying constraints
- \`check {}\` verifies assertions

## Example
\`\`\`
sig Node {
  edges: set Node
}

run { some n: Node | #n.edges > 1 } for 5
\`\`\`

## Resources
- [Alloy Tools](https://alloytools.org/)
- [Version 6 Overview](https://alloytools.org/alloy6.html)
- [Documentation](https://alloytools.org/documentation.html)
`
    }]
  })
);

// Resource: Example Alloy models
server.resource(
  "alloy-examples",
  "alloy://examples",
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: `# Alloy Example Models

## Simple Graph
\`\`\`alloy
sig Node {
  edges: set Node
}

// No self-loops
fact { all n: Node | n not in n.edges }

// Find a graph with a cycle
run { some n: Node | n in n.^edges } for 5
\`\`\`

## File System
\`\`\`alloy
abstract sig Object {}
sig File extends Object {}
sig Dir extends Object {
  contents: set Object
}

// No cycles in directory structure
fact { all d: Dir | d not in d.^contents }

// Find a directory with files
run { some d: Dir | some d.contents & File } for 5
\`\`\`

## State Machine
\`\`\`alloy
sig State {
  transitions: set State
}

pred reachable(s1, s2: State) {
  s2 in s1.*transitions
}

// Find a state machine with unreachable states
run { some disj s1, s2: State | not reachable[s1, s2] } for 5
\`\`\`
`
    }]
  })
);

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
