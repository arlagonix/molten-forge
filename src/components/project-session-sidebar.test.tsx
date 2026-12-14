import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectSessionSidebar, type SidebarSession } from "./project-session-sidebar";

const sessions: SidebarSession[] = Array.from({ length: 8 }, (_, i) => ({
  id: String(i), path: `/repo/session-${i}.jsonl`, name: `Conversation ${i}`,
  timestamp: "2026-10-21T10:00:00Z", modifiedAt: 0,
}));

function render(override: Partial<Parameters<typeof ProjectSessionSidebar>[0]> = {}) {
  return renderToStaticMarkup(createElement(ProjectSessionSidebar, {
    cwd: "/repo", recentProjects: ["/another"], projects: [], sessions,
    sessionsLoading: false, sessionsError: false,
    activeSessionPath: sessions[0].path, disabled: false, newSessionBusy: false,
    onOpenSession: () => {}, onActivateProject: () => {}, onNewSessionInProject: () => {}, onOpenInExplorer: () => {},
    ...override,
  }));
}

describe("collapsible workspace sessions", () => {
  it("expands only the active project, with five visible chats and Show more", () => {
    const markup = render();
    expect(markup).toContain('aria-label="Projects and Pi sessions"');
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain("Conversation 0");
    expect(markup).toContain("Conversation 4");
    expect(markup).not.toContain("Conversation 5");
    expect(markup).toContain("Show 5 more (3)");
  });

  it("retains the selected session styling and disables navigation during generation", () => {
    const markup = render({ disabled: true });
    expect(markup).toMatch(/class="session-row project-session-row active"[^>]*disabled/);
    expect(markup).toContain('title="Active Pi project"');
  });

  it("handles an empty active project without invented conversations", () => {
    const markup = render({ sessions: [], activeSessionPath: null });
    expect(markup).toContain("No saved conversations");
    expect(markup).not.toContain("Show 5 more");
    expect(markup).toContain("Open repo in Explorer");
  });

  it("shows one loading placeholder, never stale session rows, until a new project is ready", () => {
    const markup = render({ sessionsLoading: true });
    expect(markup.match(/Loading sessions…/g)).toHaveLength(1);
    expect(markup).not.toContain("Conversation 0");
    expect(markup).not.toContain("No saved conversations");
    expect(markup).not.toContain("Could not load sessions");
  });

  it("shows a missing-folder message in the inactive group without hiding the current conversation", () => {
    const markup = render({ missingProjectPath: "/another" });
    expect(markup).toContain("Folder not found");
    expect(markup).toContain("Conversation 0");
    expect(markup).not.toContain("Could not load sessions");
  });

  it("shows load failures in the expanded project instead of an empty list", () => {
    const markup = render({ sessions: [], sessionsError: true });
    expect(markup).toContain('role="alert">Could not load sessions');
    expect(markup).not.toContain("No saved conversations");
  });

  it("never exposes stale conversations when the expanded project session lookup fails", () => {
    const markup = render({ sessionsError: true });
    expect(markup.match(/Could not load sessions/g)).toHaveLength(1);
    expect(markup).not.toContain("Conversation 0");
    expect(markup).not.toContain("Show 5 more");
  });
});


describe("sidebar transition and selection contracts", () => {
  it("renders the full-row selectable session surface, not an inset title badge", () => {
    const markup = render();
    expect(markup).toContain('class="session-row project-session-row active"');
    expect(markup).toContain('class="project-session-animated expanded');
    expect(markup).not.toContain('project-session-chat-icon');
  });
});


describe("sidebar pagination animation contracts", () => {
  it("animates batches only when requested and respects reduced motion", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const source = readFileSync(resolve(process.cwd(), "src/components/project-session-sidebar.tsx"), "utf8");
    expect(source).toContain("pendingBatchAnimationRef.current");
    expect(source).toContain("container.animate(");
    expect(source).toContain('prefers-reduced-motion: reduce');
    expect(source).toContain('direction: "more" | "less"');
  });
});


describe("project new-session action", () => {
  it("shows an independently focusable new-session button for active and inactive projects", () => {
    const markup = render();
    expect(markup).toContain('aria-label="New session in repo"');
    expect(markup).toContain('aria-label="New session in another"');
    expect(markup).toContain('project-session-new');
  });
});

describe("project quick-action hover styling", () => {
  it("reveals Explorer and New session together on hover, not just on parent focus", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(css).toMatch(/\.project-session-heading:hover \.project-session-explorer,[\s\S]*?\.project-session-heading:hover \.project-session-new/);
    expect(css).not.toContain(".project-session-heading:focus-within .project-session-new");
    expect(css).toContain(".project-session-new:focus-visible");
    expect(css).toMatch(/\.project-session-new:hover:not\(:disabled\)\s*\{\s*cursor:\s*pointer;/);
  });
});

describe("project quick-action overlay and name reveal", () => {
  it("retains the full project title, one marquee, and separately labeled actions", () => {
    const long = "very-very-long-project-title-for-a-narrow-sidebar";
    const markup = render({ cwd: `/repo/${long}`, recentProjects: ["/another"] });
    expect(markup).toContain(`aria-label="${long}"`);
    expect(markup).toContain("project-path-viewport project-session-name");
    expect(markup).toContain(`title="/repo/${long}"`);
    expect(markup).toContain(`aria-label="New session in ${long}"`);
  });

  it("overlays actions instead of reserving hidden flex width and reveals them on keyboard focus", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
    expect(css).toMatch(/\.project-session-heading \.project-session-new\s*\{ right: 6px; \}/);
    expect(css).toMatch(/\.project-session-heading \.project-session-explorer,\s*\.project-session-heading \.project-session-new\s*\{[^}]*position: absolute;/);
    expect(css).toMatch(/\.project-session-heading:is\(:hover, :focus-within\) \.project-session-activate \{ padding-right:/);
    expect(css).toContain("project-session-name-reveal");
    expect(css).toMatch(/@media \(hover: none\) and \(any-hover: none\) and \(pointer: coarse\)/);
  });
});

describe("project list cap and reachability", () => {
  const manyProjects = Array.from({ length: 30 }, (_, index) => `/repo/p${index}`);
  const manySummaries = manyProjects.map((cwd) => ({ cwd, activityTimestamp: "2026-10-21T10:00:00Z" }));

  it("pages projects with the same Show more / Show less buttons as sessions", () => {
    const markup = render({ cwd: "/repo/p0", recentProjects: manyProjects, projects: manySummaries });
    expect(markup).toContain("Show 12 more (18)");
    // Show less only appears once the list has been grown past one batch.
    expect(markup).not.toContain("Show less");
    expect(markup).toContain('aria-label="p0"');
    expect(markup).not.toContain('aria-label="p12"');
    expect(markup).not.toContain('aria-label="p29"');
  });

  it("renders no pagination buttons when every project already fits", () => {
    const markup = render();
    expect(markup).not.toContain("Show 12 more");
    expect(markup).not.toContain("Show less");
  });

  it("does not list projects whose folder is gone", () => {
    const markup = render({
      cwd: "/repo",
      recentProjects: ["/repo/gone"],
      projects: [
        { cwd: "/repo", activityTimestamp: "2026-10-21T10:00:00Z" },
        { cwd: "/repo/gone", activityTimestamp: "2026-10-22T10:00:00Z", reachable: false },
      ],
    });
    // A deleted folder cannot host a session, so the row offers nothing to do.
    expect(markup).not.toContain('aria-label="gone"');
    expect(markup).not.toContain("Folder not found");
  });

  it("keeps listing the active project even when its folder is gone", () => {
    // The user is already inside it; hiding the row would strand the open chat.
    const markup = render({
      cwd: "/repo/gone",
      recentProjects: ["/repo"],
      projects: [
        { cwd: "/repo", activityTimestamp: "2026-10-21T10:00:00Z" },
        { cwd: "/repo/gone", activityTimestamp: "2026-10-22T10:00:00Z", reachable: false },
      ],
    });
    expect(markup).toContain('aria-label="gone"');
  });

  it("keeps the active project visible even when it sorts past the cap", () => {
    // A much older project further down the activity order is still where the
    // user is, so the sidebar must never hide their current location.
    const summaries = manyProjects.map((cwd, index) => ({
      cwd, activityTimestamp: `2026-10-${String(30 - index).padStart(2, "0")}T10:00:00Z`,
    }));
    const markup = render({ cwd: "/repo/p29", recentProjects: manyProjects, projects: summaries });
    expect(markup).toContain('aria-label="p29"');
    expect(markup).toContain('aria-label="p0"');
  });
});


describe("threaded sidebar and session actions", () => {
  it("keeps forks of forks in their family and offers a flat view", () => {
    const nested: SidebarSession[] = [
      {...sessions[0],name:"Parent"}, {...sessions[1],name:"Child",parentSessionPath:sessions[0].path}, {...sessions[2],name:"Grandchild",parentSessionPath:sessions[1].path},
    ];
    const threaded = render({sessions:nested,onRenameSession:() => {},onRevealSession:() => {},onDeleteSession:() => {}});
    expect(threaded).toContain("Collapse forks of Parent");
    expect(threaded).toContain("Collapse forks of Child");
    expect(threaded).toContain("Actions for Grandchild");
    expect(threaded).toContain("--session-depth:2");
    expect(render({sessions:nested,viewMode:"flat"})).not.toContain("Collapse forks of");
  });
});

it("shows incognito between project actions without making it a saved session", () => {
  const markup = render({ sessions: [], activeSessionPath: null, incognito: true, onNewIncognito: () => {}, onCloseIncognito: () => {} });
  expect(markup.indexOf("project-session-explorer")).toBeLessThan(markup.indexOf("project-session-incognito"));
  expect(markup.indexOf("project-session-incognito")).toBeLessThan(markup.indexOf("project-session-new"));
  expect(markup).toContain("Close incognito session");
  expect(markup).not.toContain("No saved conversations");
  expect(markup).not.toContain("Actions for Incognito session");
});

it("allows saved-history navigation while the sole Pi runtime works elsewhere", () => {
  const markup = render({ newSessionBusy: true, runtimeBusy: true, workingSessionPath: sessions[0].path,
    activeSessionPath: sessions[1].path, viewingRuntime: false });
  expect(markup).toContain('aria-label="Pi working"');
  expect(markup).toContain('aria-label="Pi working in this project"');
  expect(markup).toMatch(/class="session-row project-session-row active"(?![^>]*disabled)[^>]*>/);
  expect(markup).toMatch(/aria-label="New session in another"[^>]*disabled/);
});


it("shows a live first prompt before Pi persists a session, even while browsing another chat", () => {
  const markup = render({ sessions: [], activeSessionPath: null, pendingRuntimeTitle: "Write a new file", runtimeBusy: true, newSessionBusy: true, viewingRuntime: false, onReturnToRuntime: () => {} });
  expect(markup).toContain("Write a new file");
  expect(markup).toContain('aria-label="Pi working"');
  expect(markup).not.toContain("No saved conversations");
  expect(markup).not.toContain("Actions for Write a new file");
});

it("does not render the transient runtime row inside a different project", () => {
  const markup = render({ cwd: "/another", runtimeProject: "/repo", pendingRuntimeTitle: "Write a new file", runtimeBusy: true, viewingRuntime: false });
  expect(markup).not.toContain("Write a new file");
});

it("keeps the row menu hidden while disabled and replaces either trailing status when enabled", async () => {
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
  // The two-class selector must outrank the global button:disabled opacity.
  expect(css).toMatch(/\.session-row-host\s+\.session-row-menu-trigger\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none;/);
  expect(css).toMatch(/\.session-row-host\.menu-open\s+\.session-row-menu-trigger:not\(:disabled\)\s*\{[^}]*opacity:\s*1;/);
  expect(css).toMatch(/\.session-row-host:has\(\.session-row-menu-trigger:not\(:disabled\)\):is\(:hover,\s*:focus-within,\s*\.menu-open\)\s+:is\(\.session-date,\s*\.session-working-spinner\)\s*\{[^}]*visibility:\s*hidden;/);
  const markup = render({ runtimeBusy: true, newSessionBusy: true, workingSessionPath: sessions[0].path, onRenameSession: () => {} });
  expect(markup).toContain('aria-label="Pi working"');
  expect(markup).toMatch(/aria-label="Actions for Conversation 0"[^>]*disabled/);
});


it("shows only a loading spinner on the destination throughout a session switch", () => {
  const destination = sessions[1];
  // Pi may still report the old active session while switch_session is pending.
  for (const activeSessionPath of [sessions[0].path, destination.path]) {
    for (const newSessionBusy of [false, true]) {
      const markup = render({ activeSessionPath, newSessionBusy,
        loadingSessionPath: destination.path, onRenameSession: () => {} });
      const row = markup.match(/<button[^>]*title="Conversation 1"[^>]*>[\s\S]*?<\/button>/)?.[0];
      expect(row).toContain('aria-label="Loading conversation"');
      expect(row).not.toContain('session-date');
      expect(markup).toMatch(/aria-label="Actions for Conversation 1"[^>]*disabled/);
      const other = markup.match(/<button[^>]*title="Conversation 0"[^>]*>[\s\S]*?<\/button>/)?.[0];
      expect(other).toContain('session-date');
    }
  }
  const settled = render({ activeSessionPath: destination.path, loadingSessionPath: null, onRenameSession: () => {} });
  expect(settled).not.toContain('aria-label="Loading conversation"');
  expect(settled).not.toMatch(/aria-label="Actions for Conversation 1"[^>]*disabled/);
});
