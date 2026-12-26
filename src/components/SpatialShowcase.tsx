import { useLayoutEffect, useRef, type ReactNode } from "react";
import { spatialMedia } from "../lib/spatialMedia";
import { clamp, showcasePose } from "../lib/showcasePose";
import roomUrl from "./showcase-room.jpg?inline";
import "./spatialShowcase.css";

export function SpatialShowcase({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const stage = stageRef.current!;
    const screen = screenRef.current!;
    const room = roomRef.current!;
    const prompt = promptRef.current!;
    const skip = skipRef.current!;
    const compact = matchMedia(spatialMedia.compact);
    const reduced = matchMedia(spatialMedia.reduced);
    let frame = 0;
    let lastTime = 0;
    let progress = 0;
    let finished = false;

    function stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.removeEventListener("keydown", onKey, true);
      compact.removeEventListener("change", queue);
      reduced.removeEventListener("change", queue);
      skip.removeEventListener("click", onSkip);
    }

    function finish(moveFocus = false) {
      if (finished) return;
      finished = true;
      stop();
      screen.inert = false;
      screen.removeAttribute("style");
      stage.classList.remove("is-entering");
      room.hidden = true;
      prompt.hidden = true;
      window.scrollTo(0, 0);
      if (moveFocus) screen.focus({ preventScroll: true });
    }

    function onSkip() {
      finish(true);
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.stopPropagation();
      onSkip();
    }

    function draw(now: number) {
      frame = 0;
      if (compact.matches || reduced.matches) {
        finish();
        return;
      }
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (width <= 0 || height <= 0) return;
      const travel = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const target = travel - window.scrollY <= 1 ? 1 : clamp(window.scrollY / travel);
      const elapsed = lastTime ? Math.min(180, now - lastTime) : 17;
      lastTime = now;
      const distance = target - progress;
      const response = 1 - Math.exp(-elapsed / (53 - 22 * clamp(Math.abs(distance) * 5)));
      progress = Math.abs(distance) < .0005 ? target : progress + distance * response;
      if (target === 1 && progress > .9986) {
        finish();
        return;
      }

      const pose = showcasePose(progress, width, height);
      const { edge, hint, x, y, perspective, yaw, scale } = pose;
      room.style.transform = `scale(${pose.roomScale})`;
      screen.style.transform = `translate3d(${x}px, ${y}px, 0) perspective(${perspective}px) rotateY(${yaw}deg) scale(${scale})`;
      screen.style.borderRadius = `${40 * edge}px`;
      screen.style.setProperty("--spatial-edge", String(edge));
      screen.style.setProperty("--spatial-glint", `${pose.reflection}%`);
      prompt.style.opacity = String(hint);
      if (hint < .12 && prompt.contains(document.activeElement)) skip.blur();
      prompt.inert = hint < .12;
      if (progress !== target) queue();
      else lastTime = 0;
    }

    function queue() {
      if (!finished && !frame) frame = requestAnimationFrame(draw);
    }

    if (!stage.classList.contains("is-entering")) return;
    window.scrollTo(0, 0);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue, { passive: true });
    window.addEventListener("keydown", onKey, true);
    compact.addEventListener("change", queue);
    reduced.addEventListener("change", queue);
    skip.addEventListener("click", onSkip);
    draw(performance.now());

    return stop;
  }, []);

  const play = !matchMedia(spatialMedia.compact).matches && !matchMedia(spatialMedia.reduced).matches;

  return (
    <div ref={stageRef} className={play ? "spatial-showcase is-entering" : "spatial-showcase"}>
      <div ref={roomRef} className="spatial-room" hidden={!play} aria-hidden="true">
        {play && <img src={roomUrl} alt="" width="1672" height="941" fetchPriority="high" />}
      </div>
      <div ref={screenRef} className="spatial-screen" inert={play} tabIndex={-1}>
        {children}
      </div>
      <div ref={promptRef} className="spatial-prompt" hidden={!play}>
        <span className="spatial-scroll-hint" aria-hidden="true">滚动进入</span>
        <button ref={skipRef} type="button">直接进入</button>
      </div>
    </div>
  );
}
