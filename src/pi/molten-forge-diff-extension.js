import { readFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
const CONTEXT_LINES = 3;
const MAX_MYERS_DISTANCE = 480;
const MAX_PERSISTED_CHANGED_LINES = 2400;
const MAX_PERSISTED_CHANGED_CHARS = 200_000;
const MAX_PERSISTED_HUNKS = 120;
function normalizeLf(text) {
    return String(text ?? "").replace(/\r\n?/g, "\n");
}
function splitLines(text) {
    const normalized = normalizeLf(text);
    if (!normalized)
        return [];
    const lines = normalized.split("\n");
    if (lines[lines.length - 1] === "")
        lines.pop();
    return lines;
}
function lineEnding(text) {
    const value = String(text ?? "");
    const hasCrlf = /\r\n/.test(value);
    const withoutCrlf = value.replace(/\r\n/g, "");
    const hasLf = /\n/.test(withoutCrlf);
    const hasCr = /\r/.test(withoutCrlf);
    const kinds = Number(hasCrlf) + Number(hasLf) + Number(hasCr);
    if (kinds === 0)
        return "none";
    if (kinds > 1)
        return "mixed";
    if (hasCrlf)
        return "crlf";
    return hasCr ? "cr" : "lf";
}
function endsWithLineBreak(text) {
    return /(?:\r\n|\r|\n)$/.test(String(text ?? ""));
}
function textFormatChanges(before, after) {
    if (before == null || after == null)
        return {};
    const beforeEnding = lineEnding(before);
    const afterEnding = lineEnding(after);
    const beforeFinalNewline = endsWithLineBreak(before);
    const afterFinalNewline = endsWithLineBreak(after);
    return {
        lineEndingChange: beforeEnding !== afterEnding && beforeEnding !== "none" && afterEnding !== "none"
            ? `${beforeEnding.toUpperCase()} → ${afterEnding.toUpperCase()}`
            : undefined,
        finalNewlineChange: beforeFinalNewline !== afterFinalNewline ? (afterFinalNewline ? "added" : "removed") : undefined,
    };
}
function mapGet(map, key) {
    const value = map.get(key);
    return value === undefined ? Number.NEGATIVE_INFINITY : value;
}
/**
 * Myers line diff. It is intentionally bounded because a complete rewrite is
 * more useful as a compact "diff too large" summary than as thousands of
 * persisted +/- rows in every Pi session.
 */
export function diffLineOperations(oldLines, newLines, maxDistance = MAX_MYERS_DISTANCE) {
    const n = oldLines.length;
    const m = newLines.length;
    if (n === 0)
        return newLines.map((line) => ({ type: "add", line }));
    if (m === 0)
        return oldLines.map((line) => ({ type: "remove", line }));
    const max = n + m;
    const limit = Math.min(max, maxDistance);
    const frontier = new Map([[1, 0]]);
    const trace = [];
    for (let distance = 0; distance <= limit; distance += 1) {
        trace.push(new Map(frontier));
        for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
            let x;
            if (diagonal === -distance ||
                (diagonal !== distance && mapGet(frontier, diagonal - 1) < mapGet(frontier, diagonal + 1))) {
                x = mapGet(frontier, diagonal + 1);
                if (!Number.isFinite(x))
                    x = 0;
            }
            else {
                x = mapGet(frontier, diagonal - 1) + 1;
                if (!Number.isFinite(x))
                    x = 0;
            }
            let y = x - diagonal;
            while (x < n && y < m && oldLines[x] === newLines[y]) {
                x += 1;
                y += 1;
            }
            frontier.set(diagonal, x);
            if (x >= n && y >= m) {
                const operations = [];
                let backX = n;
                let backY = m;
                for (let backDistance = distance; backDistance >= 0; backDistance -= 1) {
                    const previousFrontier = trace[backDistance];
                    const backDiagonal = backX - backY;
                    let previousDiagonal;
                    if (backDiagonal === -backDistance ||
                        (backDiagonal !== backDistance &&
                            mapGet(previousFrontier, backDiagonal - 1) < mapGet(previousFrontier, backDiagonal + 1))) {
                        previousDiagonal = backDiagonal + 1;
                    }
                    else {
                        previousDiagonal = backDiagonal - 1;
                    }
                    let previousX = mapGet(previousFrontier, previousDiagonal);
                    if (!Number.isFinite(previousX))
                        previousX = 0;
                    const previousY = previousX - previousDiagonal;
                    while (backX > previousX && backY > previousY) {
                        operations.push({ type: "context", line: oldLines[backX - 1] });
                        backX -= 1;
                        backY -= 1;
                    }
                    if (backDistance === 0)
                        break;
                    if (backX === previousX) {
                        operations.push({ type: "add", line: newLines[backY - 1] });
                        backY -= 1;
                    }
                    else {
                        operations.push({ type: "remove", line: oldLines[backX - 1] });
                        backX -= 1;
                    }
                }
                return operations.reverse();
            }
        }
    }
    return null;
}
function countConsecutiveContextBefore(rows, index) {
    let count = 0;
    for (let cursor = index - 1; cursor >= 0 && rows[cursor].type === "context"; cursor -= 1)
        count += 1;
    return count;
}
function countConsecutiveContextAfter(rows, index) {
    let count = 0;
    for (let cursor = index + 1; cursor < rows.length && rows[cursor].type === "context"; cursor += 1)
        count += 1;
    return count;
}
function rowsWithLineNumbers(operations) {
    let oldLine = 1;
    let newLine = 1;
    return operations.map((operation) => {
        if (operation.type === "context") {
            const row = { type: "context", text: operation.line, oldLine, newLine };
            oldLine += 1;
            newLine += 1;
            return row;
        }
        if (operation.type === "remove") {
            const row = { type: "remove", text: operation.line, oldLine };
            oldLine += 1;
            return row;
        }
        const row = { type: "add", text: operation.line, newLine };
        newLine += 1;
        return row;
    });
}
function buildHunks(rows, contextLines = CONTEXT_LINES) {
    const changeGroups = [];
    for (let index = 0; index < rows.length;) {
        if (rows[index].type === "context") {
            index += 1;
            continue;
        }
        const start = index;
        while (index < rows.length && rows[index].type !== "context")
            index += 1;
        changeGroups.push({ start, end: index - 1 });
    }
    if (changeGroups.length === 0)
        return { hunks: [], skippedAfter: rows.length };
    const ranges = changeGroups.map((group) => ({
        start: group.start - Math.min(contextLines, countConsecutiveContextBefore(rows, group.start)),
        end: group.end + Math.min(contextLines, countConsecutiveContextAfter(rows, group.end)),
    }));
    const merged = [];
    for (const range of ranges) {
        const previous = merged[merged.length - 1];
        if (previous && range.start <= previous.end + 1)
            previous.end = Math.max(previous.end, range.end);
        else
            merged.push({ ...range });
    }
    const hunks = [];
    let previousEnd = -1;
    for (const range of merged) {
        const omitted = rows.slice(previousEnd + 1, range.start).filter((row) => row.type === "context").length;
        const lines = rows.slice(range.start, range.end + 1);
        const first = lines[0];
        hunks.push({
            oldStart: first.oldLine ?? (first.newLine ?? 1),
            newStart: first.newLine ?? (first.oldLine ?? 1),
            skippedBefore: omitted,
            lines,
        });
        previousEnd = range.end;
    }
    const skippedAfter = rows.slice(previousEnd + 1).filter((row) => row.type === "context").length;
    return { hunks, skippedAfter };
}
function fallbackOperations(oldLines, newLines) {
    let prefix = 0;
    while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix])
        prefix += 1;
    let oldSuffix = oldLines.length;
    let newSuffix = newLines.length;
    while (oldSuffix > prefix && newSuffix > prefix && oldLines[oldSuffix - 1] === newLines[newSuffix - 1]) {
        oldSuffix -= 1;
        newSuffix -= 1;
    }
    return [
        ...oldLines.slice(0, prefix).map((line) => ({ type: "context", line })),
        ...oldLines.slice(prefix, oldSuffix).map((line) => ({ type: "remove", line })),
        ...newLines.slice(prefix, newSuffix).map((line) => ({ type: "add", line })),
        ...oldLines.slice(oldSuffix).map((line) => ({ type: "context", line })),
    ];
}
export function buildFileDiff(path, oldContent, newContent, options = {}) {
    const contextLines = Number.isFinite(options.contextLines) ? Math.max(0, options.contextLines) : CONTEXT_LINES;
    const oldText = oldContent == null ? "" : String(oldContent);
    const newText = String(newContent ?? "");
    const oldLines = splitLines(oldText);
    const newLines = splitLines(newText);
    const kind = oldContent == null ? "create" : "modify";
    let operations = diffLineOperations(oldLines, newLines, options.maxDistance ?? MAX_MYERS_DISTANCE);
    const exactLineDiff = operations !== null;
    if (!operations)
        operations = fallbackOperations(oldLines, newLines);
    const added = operations.filter((row) => row.type === "add").length;
    const removed = operations.filter((row) => row.type === "remove").length;
    const formatChanges = textFormatChanges(oldContent, newText);
    const changedChars = operations.reduce((total, row) => total + (row.type === "context" ? 0 : row.line.length), 0);
    const tooLarge = added + removed > (options.maxPersistedChangedLines ?? MAX_PERSISTED_CHANGED_LINES) ||
        changedChars > (options.maxPersistedChangedChars ?? MAX_PERSISTED_CHANGED_CHARS);
    // If the bounded Myers pass gives up, keep only a summary. The fallback
    // operations are good enough to count changed lines, but not precise enough
    // to present as a trustworthy user-facing hunk.
    const omitHunks = tooLarge || !exactLineDiff;
    const numbered = omitHunks ? [] : rowsWithLineNumbers(operations);
    const { hunks, skippedAfter } = omitHunks ? { hunks: [], skippedAfter: 0 } : buildHunks(numbered, contextLines);
    const limitedHunks = hunks.length > (options.maxPersistedHunks ?? MAX_PERSISTED_HUNKS) ? [] : hunks;
    const truncated = omitHunks || limitedHunks.length !== hunks.length;
    return {
        version: 1,
        path: String(path ?? ""),
        kind,
        oldLineCount: oldLines.length,
        newLineCount: newLines.length,
        added,
        removed,
        hunks: limitedHunks,
        skippedAfter: limitedHunks.length ? skippedAfter : 0,
        truncated,
        exactLineDiff,
        ...formatChanges,
    };
}
function countPatchChanges(patch) {
    let added = 0;
    let removed = 0;
    for (const line of String(patch ?? "").split(/\r?\n/)) {
        if (line.startsWith("+") && !line.startsWith("+++"))
            added += 1;
        else if (line.startsWith("-") && !line.startsWith("---"))
            removed += 1;
    }
    return { added, removed };
}
async function readTextIfExists(filePath) {
    try {
        return await readFile(filePath, "utf8");
    }
    catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
            return null;
        throw error;
    }
}
function resolveToolPath(cwd, toolPath) {
    const raw = String(toolPath ?? "");
    const baseCwd = typeof cwd === "string" && cwd ? cwd : process.cwd();
    return isAbsolute(raw) ? raw : resolve(baseCwd, raw);
}
function mutationPathKey(filePath) {
    return process.platform === "win32" ? filePath.toLowerCase() : filePath;
}
export const ASSISTANT_FORK_COMMAND = "mf-fork-at";

/** A custom message can arrive between tool-call and tool-result entries.
 * Reject a fork that would leave an unresolved call in the copied history. */
export function hasUnfinishedToolsAt(branch, entryId) {
    const pending = new Set();
    for (const entry of branch) {
        if (entry.type === "message") {
            const message = entry.message;
            if (message?.role === "assistant") {
                for (const part of Array.isArray(message.content) ? message.content : []) {
                    if (part?.type === "toolCall") {
                        if (typeof part.id !== "string" || !part.id)
                            return true;
                        pending.add(part.id);
                    }
                }
            }
            else if (message?.role === "toolResult")
                pending.delete(message.toolCallId);
        }
        if (entry.id === entryId)
            return pending.size > 0;
    }
    return true;
}
/** RPC fork only accepts user entries. The native extension command can
 * preserve an assistant or visible custom message at the fork point. */
export async function forkAtAssistantEntry(args, ctx) {
    const entryId = String(args ?? "").trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(entryId)) {
        ctx.ui.notify("Invalid message ID.", "error");
        return;
    }
    if (typeof ctx.isIdle === "function" && !ctx.isIdle()) {
        ctx.ui.notify("Forking is unavailable while Pi is busy.", "error");
        return;
    }
    const branch = ctx.sessionManager.getBranch();
    const selected = branch.find((entry) => entry.id === entryId);
    const assistant = selected?.type === "message" && selected.message?.role === "assistant";
    const extension = selected?.type === "custom_message" && selected.display === true;
    if (!assistant && !extension) {
        ctx.ui.notify("This message is no longer a forkable entry on the active Pi branch.", "error");
        return;
    }
    if ((assistant && ["toolUse", "error", "aborted"].includes(selected.message.stopReason))
        || (extension && hasUnfinishedToolsAt(branch, entryId))) {
        ctx.ui.notify("Forking is unavailable from an unfinished or failed response or an incomplete tool call.", "error");
        return;
    }
    if (typeof ctx.fork !== "function") {
        ctx.ui.notify("This Pi version does not support forking at this entry.", "error");
        return;
    }
    await ctx.fork(entryId, { position: "at" });
}

export const TREE_NAVIGATION_COMMAND = "mf-tree-at";

/** Pi owns the branch mutation. No direct edits to session files. */
export async function navigateSessionTree(args, ctx) {
  const entryId = String(args ?? "").trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(entryId) || !ctx.sessionManager.getEntries().some((entry) => entry.id === entryId)) {
    throw new Error("Invalid Pi tree entry.");
  }
  if (typeof ctx.navigateTree !== "function") throw new Error("This Pi version does not support tree navigation.");
  const result = await ctx.navigateTree(entryId, { summarize: false });
  if (result?.cancelled) throw new Error("Pi tree navigation was cancelled.");
}

// Pi's native version banner is interactive-only. Use its official release
// feed instead of private SDK imports, without installing or updating anything.
export async function fetchPiStartupRelease(fetcher = fetch, env = process.env) {
  if (env.PI_OFFLINE || env.PI_SKIP_VERSION_CHECK) return undefined;
  try {
    const response = await fetcher("https://pi.dev/api/latest-version", {
      headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return undefined;
    const data = await response.json();
    if (typeof data?.version !== "string" || !data.version.trim()) return undefined;
    return { version: data.version.trim(), ...(typeof data.note === "string" && data.note.trim() ? { note: data.note.trim() } : {}) };
  } catch { return undefined; }
}

export default function moltenForgeDiffExtension(pi) {
  let releaseRequest;
  const publishRelease = (ctx) => {
    if (typeof ctx?.ui?.setStatus !== "function") return;
    releaseRequest ??= fetchPiStartupRelease();
    void releaseRequest.then(release => {
      if (release) ctx.ui.setStatus("molten-forge.pi-release", JSON.stringify(release));
    }).catch(() => {});
  };
  // Presentation-only lifecycle metadata in Pi's native session tree. This
  // is independent of the optional tool-description extension and never
  // enters the model context. No tool or process lifecycle is changed.
  if (typeof pi.appendEntry === "function") {
    let run = null;
    let sequence = 0;
    const markRun = (phase, id) => {
      try { pi.appendEntry("molten-forge.agent-run.v1", { phase, id, timestamp: Date.now() }); }
      catch (error) { console.warn(`[Molten Forge] Could not persist run boundary: ${String(error)}`); }
    };
    const resetRun = () => { run = null; };
    pi.on("session_start", (_event, ctx) => { resetRun(); publishRelease(ctx); });
    pi.on("session_shutdown", resetRun);
    pi.on("agent_start", () => {
      if (run !== null) return; // retries/continuations belong to the same run
      run = `${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2)}`;
      markRun("start", run);
    });
    pi.on("agent_settled", () => {
      if (run !== null) { const id = run; run = null; markRun("settled", id); }
    });
  }

  // On-demand, read-only introspection via the existing RPC extension bridge.
  pi.registerCommand?.("mf-system-prompt", {
    description: "Inspect the current system prompt (Molten Forge)",
    handler: async (args, ctx) => {
      const requestId = args.trim();
      if (!/^[a-z0-9-]{1,80}$/i.test(requestId)) return;
      let reply;
      try {
        if (typeof ctx.getSystemPrompt !== "function") throw new Error("This Pi version does not expose its system prompt.");
        const prompt = ctx.getSystemPrompt();
        if (typeof prompt !== "string") throw new Error("Pi did not return a system prompt string.");
        reply = { prompt };
      } catch (error) {
        reply = { error: error instanceof Error ? error.message : String(error) };
      }
      ctx.ui.setStatus(`mf-system-prompt:${requestId}`, JSON.stringify(reply));
    },
  });
  pi.registerCommand?.(TREE_NAVIGATION_COMMAND, {
    description: "Navigate to an existing Pi session tree entry (Molten Forge)",
    handler: navigateSessionTree,
  });
    // This is a Pi-owned session operation; Molten Forge only supplies the button.
    pi.registerCommand?.(ASSISTANT_FORK_COMMAND, {
        description: "Fork after a completed assistant or visible extension message (Molten Forge)",
        handler: forkAtAssistantEntry,
    });
    const pendingMutations = new Map();
    const activeMutationsByPath = new Map();
    pi.on("tool_call", async (event, ctx) => {
        if (event.toolName !== "write" && event.toolName !== "edit")
            return;
        const toolPath = event.input?.path;
        if (typeof toolPath !== "string" || !toolPath)
            return;
        const absolutePath = resolveToolPath(ctx?.cwd, toolPath);
        const pathKey = mutationPathKey(absolutePath);
        const activeCalls = activeMutationsByPath.get(pathKey) ?? new Set();
        const baselineConflict = activeCalls.size > 0;
        activeCalls.add(event.toolCallId);
        activeMutationsByPath.set(pathKey, activeCalls);
        // `undefined` means the snapshot failed or a same-path mutation is already
        // in flight. `null` specifically means the path did not exist.
        let before;
        if (!baselineConflict) {
            try {
                before = await readTextIfExists(absolutePath);
            }
            catch {
                // Diff capture must never block the actual Pi tool.
            }
        }
        pendingMutations.set(event.toolCallId, {
            toolName: event.toolName,
            path: toolPath,
            absolutePath,
            pathKey,
            before,
            baselineConflict,
        });
    });
    pi.on("tool_result", async (event) => {
        if (event.toolName !== "write" && event.toolName !== "edit")
            return;
        const pending = pendingMutations.get(event.toolCallId);
        pendingMutations.delete(event.toolCallId);
        if (!pending)
            return;
        const activeCalls = activeMutationsByPath.get(pending.pathKey);
        activeCalls?.delete(event.toolCallId);
        if (activeCalls?.size === 0)
            activeMutationsByPath.delete(pending.pathKey);
        const finalPath = typeof event.input?.path === "string" ? event.input.path : pending.path;
        // Another extension may rewrite tool inputs after our pre-hook. If the
        // target path changed, the captured baseline no longer belongs to this
        // operation, so prefer no diff over a misleading one.
        if (finalPath !== pending.path)
            return;
        let actualAfter;
        if (event.isError || event.toolName === "edit") {
            try {
                actualAfter = await readTextIfExists(pending.absolutePath);
            }
            catch {
                // A failed follow-up read should only disable the diff, never affect
                // the real tool result.
            }
        }
        if (event.toolName === "write") {
            const requestedAfter = typeof event.input?.content === "string" ? event.input.content : null;
            if (requestedAfter == null || pending.before === undefined)
                return;
            if (event.isError) {
                // Pi's write checks abort both before and after writeFile. It can
                // therefore report an error after the bytes were already written.
                // Only show a diff in that case when the filesystem confirms it.
                if (actualAfter !== requestedAfter)
                    return;
                const diff = buildFileDiff(pending.path, pending.before, actualAfter);
                diff.applied = true;
                diff.executionError = true;
                return {
                    details: {
                        ...(event.details && typeof event.details === "object" ? event.details : {}),
                        moltenForgeDiff: diff,
                    },
                };
            }
            // On success the requested content is the authoritative result of this
            // tool call. Do not re-read here: a subsequent queued write to the same
            // path may already have started by the time tool_result is observed.
            const diff = buildFileDiff(pending.path, pending.before, requestedAfter);
            diff.applied = true;
            diff.executionError = false;
            return {
                details: {
                    ...(event.details && typeof event.details === "object" ? event.details : {}),
                    moltenForgeDiff: diff,
                },
            };
        }
        if (event.toolName === "edit" && event.isError) {
            if (pending.before === undefined || typeof actualAfter !== "string")
                return;
            // Normally a failed edit is a no-op. If the filesystem differs, retain
            // the real before/after state and flag it so the UI does not imply a
            // clean success.
            if (actualAfter === pending.before)
                return;
            const diff = buildFileDiff(pending.path, pending.before, actualAfter);
            diff.applied = true;
            diff.executionError = true;
            return {
                details: {
                    ...(event.details && typeof event.details === "object" ? event.details : {}),
                    moltenForgeDiff: diff,
                },
            };
        }
        if (event.toolName === "edit" && event.details && typeof event.details === "object") {
            const patch = typeof event.details.patch === "string" ? event.details.patch : "";
            const counts = countPatchChanges(patch);
            const oldLineCount = typeof pending.before === "string" ? splitLines(pending.before).length : undefined;
            const newLineCount = typeof actualAfter === "string"
                ? splitLines(actualAfter).length
                : (oldLineCount == null ? undefined : oldLineCount + counts.added - counts.removed);
            return {
                details: {
                    ...event.details,
                    moltenForgeFile: {
                        path: pending.path,
                        oldLineCount,
                        newLineCount,
                        ...(pending.before !== undefined && actualAfter !== undefined
                            ? textFormatChanges(pending.before, actualAfter)
                            : {}),
                    },
                },
            };
        }
    });
}
