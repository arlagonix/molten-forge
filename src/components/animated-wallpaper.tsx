import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { useWallpaperSpeechDucking } from "../modules/tts/ui";
import { shouldPlayBackground, type BackgroundPlaybackSpeed } from "../core/appearance";

type Props = {
  url: string;
  kind: "gif" | "video";
  fallbackUrl: string;
  speed: BackgroundPlaybackSpeed;
  pauseInactive: boolean;
  audioEnabled: boolean;
  volume: number;
};

/** One noninteractive overlay, with focus changes kept out of the chat render path. */
export const AnimatedWallpaper = memo(function AnimatedWallpaper({ url, kind, fallbackUrl, speed, pauseInactive, audioEnabled, volume }: Props) {
  const [activity, setActivity] = useState(() => ({ focused: document.hasFocus(), visible: !document.hidden }));
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const duckForSpeech = useWallpaperSpeechDucking();
  const playing = shouldPlayBackground(pauseInactive, activity.focused, activity.visible);

  useEffect(() => {
    const sync = () => setActivity({ focused: document.hasFocus(), visible: !document.hidden });
    const blur = () => setActivity({ focused: false, visible: !document.hidden });
    window.addEventListener("focus", sync);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  useEffect(() => {
    if (kind === "gif" && !playing) setReady(false);
  }, [kind, playing]);

  // Volume changes must not pause, seek, or recreate the decoder.
  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume / 100 * (duckForSpeech ? 0.2 : 1);
  }, [volume, duckForSpeech]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || failed) return;
    video.playbackRate = speed;
    video.muted = !audioEnabled;
    if (!playing) {
      video.pause();
      return;
    }
    let cancelled = false;
    let awaitingGesture = false;
    const retryAudio = () => {
      if (!cancelled && awaitingGesture && audioEnabled) {
        awaitingGesture = false;
        video.muted = false;
        startPlayback();
      }
    };
    const startPlayback = () => {
      void video.play().catch((error: unknown) => {
        if (cancelled) return;
        const name = error instanceof DOMException ? error.name : undefined;
        // A restored audible preference may be blocked by WebView autoplay
        // policy. Keep the wallpaper visible and retry audio on interaction.
        if (name === "NotAllowedError") {
          if (audioEnabled && !video.muted) {
            video.muted = true;
            awaitingGesture = true;
            startPlayback();
          } else {
            awaitingGesture = audioEnabled;
          }
          return;
        }
        // Focus changes and unmounting can legitimately abort play().
        if (name !== "AbortError") setFailed(true);
      });
    };
    document.addEventListener("pointerdown", retryAudio);
    document.addEventListener("keydown", retryAudio);
    startPlayback();
    return () => {
      cancelled = true;
      document.removeEventListener("pointerdown", retryAudio);
      document.removeEventListener("keydown", retryAudio);
      video.pause();
    };
  }, [playing, speed, failed, audioEnabled]);

  // Native GIFs have no pause API. Remove the image instead of keeping an
  // animated decoder visible behind a transparent layer while the app is idle.
  const showGif = kind === "gif" && playing && !failed;
  const showVideo = kind === "video" && !failed;
  const fallback = !ready || failed || (kind === "gif" && !playing);
  return (
    <div className="animated-wallpaper" aria-hidden="true" style={{
      backgroundImage: fallback ? `url(${JSON.stringify(fallbackUrl)})` : "none",
    } as CSSProperties}>
      {showGif && <img src={url} alt="" draggable={false} onLoad={() => setReady(true)} onError={() => setFailed(true)} />}
      {showVideo && <video ref={videoRef} src={url} loop muted={!audioEnabled} playsInline preload="metadata"
        onLoadedData={() => setReady(true)} onError={() => setFailed(true)} />}
    </div>
  );
});
