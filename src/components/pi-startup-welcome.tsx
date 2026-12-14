import { memo, useMemo } from "react";
import type { CommandInfo } from "../core/chat-logic";
import { formatPiStartupVersion, piStartupSections, piUpdateAvailable, type PiRelease } from "../core/pi-startup";
import { invoke } from "@tauri-apps/api/core";

type PiStartupWelcomeProps = {
  piVersion: string | null;
  commands: CommandInfo[];
  release?: PiRelease | null;
};

export const PiStartupWelcome = memo(function PiStartupWelcome({
  piVersion,
  commands,
  release,
}: PiStartupWelcomeProps) {
  const sections = useMemo(() => piStartupSections(commands), [commands]);
  const versionLabel = formatPiStartupVersion(piVersion);
  const update = piUpdateAvailable(piVersion, release);
  const versionSuffix = versionLabel === "pi" ? "" : versionLabel.slice(2);

  return (
    <div className="pi-startup-welcome" aria-label="Pi startup information">
      <div className="pi-startup-logo"><strong>pi</strong>{versionSuffix && <span>{versionSuffix}</span>}</div>
      <div className="pi-startup-muted">escape interrupt · ctrl+c/ctrl+d clear/exit · / commands · ! bash · ctrl+o more</div>
      <div className="pi-startup-muted">Press ctrl+o to show full startup help and loaded resources.</div>

      {update && <section className="pi-startup-update" aria-label="Pi update available">
        <div className="pi-startup-update-title">Update available</div>
        <div>Pi {update.version} is available. Run <code>pi update</code>.</div>
        {update.note && <div className="pi-startup-update-note">{update.note}</div>}
        <div>Changelog: <a href="https://pi.dev/changelog" onClick={event => {
          event.preventDefault();
          void invoke("open_external_url", { url: "https://pi.dev/changelog" }).catch(console.warn);
        }}>pi.dev/changelog</a></div>
      </section>}
      <div className="pi-startup-onboarding">Pi can explain its own features and look up its docs. Ask it how to use or extend Pi.</div>

      {sections.map((section) => (
        <div className="pi-startup-section" key={section.title}>
          <div className="pi-startup-section-title">[{section.title}]</div>
          <div className="pi-startup-resource-list">{section.items.join(", ")}</div>
        </div>
      ))}
    </div>
  );
});
