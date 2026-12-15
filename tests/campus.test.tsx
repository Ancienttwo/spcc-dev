// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { walkUrl } from "../src/Campus";
import { Classroom } from "../src/Classroom";
import { EntryPage } from "../src/EntryPage";
import { WalkPage } from "../src/WalkPage";
import { Crowd } from "../src/walk/crowd";
import { loadWalk, WalkGrid } from "../src/walk/grid";
import { DAY, SchoolDay } from "../src/walk/schoolDay";
import { landingSpot } from "../src/walk/useWalk";

vi.mock("../vendor/painted-valley/scene/main_spcc.js", () => ({}));
vi.mock("../src/walk/grid", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/walk/grid")>()),
  loadWalk: vi.fn(),
}));

const grid = new WalkGrid(
  {
    x0: 0,
    y1: 3,
    step: 1,
    cols: 4,
    rows: 4,
    start: "back_gate",
    spots: [
      { id: "back_gate", zh: "後門", en: "Back gate", at: [0, 0], face: [0, 1] },
      { id: "front_gate", zh: "正門", en: "Front gate", at: [2, 1], face: [0, 1] },
    ],
  },
  new Uint8Array([255, 255]),
);
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  delete window.__tsf;
});

it("switches the entry and opens the campus, both stations and all park destinations without starting WebGL", async () => {
  await act(() => root.render(<EntryPage />));
  await act(() => host.querySelector<HTMLButtonElement>('button[lang="en"]')?.click());
  expect(host.querySelector("h1")?.textContent).toBe("Old Campus Walk");
  expect(host.querySelector(".enter")?.getAttribute("href")).toBe("/walk?lang=en");
  await act(() => host.querySelector<HTMLButtonElement>(".choose-link")?.click());
  expect(host.querySelector("dialog")?.open).toBe(true);
  expect(host.querySelectorAll(".spot")).toHaveLength(13);
  expect(loadWalk).not.toHaveBeenCalled();
});

it("defaults to the front gate and ignores unknown locations", () => {
  expect(landingSpot(grid, "").id).toBe("front_gate");
  expect(landingSpot(grid, "?spot=unknown").id).toBe("front_gate");
  const url = new URL(walkUrl("en", "back_gate"), "https://example.org");
  expect(landingSpot(grid, url.search).id).toBe("back_gate");
  expect(url.searchParams.get("lang")).toBe("en");
});

it("starts at the gate, moves to a selected spot and releases the walk on exit", async () => {
  vi.mocked(loadWalk).mockResolvedValue(grid);
  const hide = vi.fn();
  window.__tsf = {
    ready: true,
    practice: () => ({ draw() {}, close() {} }),
    crowd: new Crowd(),
    drawInside: () => {},
    setWeather: vi.fn(),
    setTram: () => {},
    heightAt: () => 0,
    setEye: vi.fn(),
    tick: vi.fn(),
    makeStudent: () => ({ hide, place: vi.fn(), pose: vi.fn(), strides: { walk: 1.1, run: 2.6 } }),
  };
  await act(async () => {
    root.render(<WalkPage />);
    await vi.dynamicImportSettled();
  });
  await act(() => window.__walk?.start("girl", { loop: false }));
  expect(window.__walk?.where()).toMatchObject({ X: 2, Y: 1 });
  await act(() => host.querySelector<HTMLButtonElement>(".weather button:nth-of-type(2)")?.click());
  expect(window.__tsf.setWeather).toHaveBeenCalledWith("rain");
  await act(() => host.querySelector<HTMLButtonElement>(".hud-button")?.click());
  await act(() => host.querySelector<HTMLButtonElement>(".spot")?.click());
  expect(host.querySelector(".landmark strong")?.textContent).toBe("後門");
  expect(window.__walk?.where()).toMatchObject({ X: 0, Y: 0 });
  await act(() => root.render(null));
  expect(hide).toHaveBeenCalledOnce();
  expect(window.__walk).toBeUndefined();
});

it("offers a retry and a way home if the renderer fails to initialize", async () => {
  vi.mocked(loadWalk).mockResolvedValue(grid);
  await act(async () => {
    root.render(<WalkPage />);
    await vi.dynamicImportSettled();
  });
  expect(host.querySelector('[role="alert"] button')?.textContent).toBe("重新載入");
  expect(host.querySelector('[role="alert"] a')?.getAttribute("href")).toBe("/");
});

it("steers with both thumbs and releases the stick when a touch is cancelled", async () => {
  const { WalkInput } = await import("../src/walk/input");
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "clientWidth", { value: 390 });
  const pad = document.createElement("div");
  pad.className = "thumb-pad";
  host.append(canvas, pad);
  const input = new WalkInput(canvas);
  const pointer = (type: string, pointerId: number, clientX: number, clientY: number) =>
    canvas.dispatchEvent(
      new PointerEvent(type, { pointerId, pointerType: "touch", clientX, clientY, bubbles: true }),
    );
  try {
    pointer("pointerdown", 1, 70, 590);
    pointer("pointermove", 1, 72, 588);
    expect(input.read()).toEqual({ forward: 0, right: 0, run: false });
    pointer("pointermove", 1, 73, 525);
    pointer("pointerdown", 2, 310, 488);
    pointer("pointermove", 2, 360, 488);
    expect(input.read()).toMatchObject({ right: 0, run: true });
    expect(input.takeTurn().heading).toBeGreaterThan(0);
    pointer("pointercancel", 1, 73, 525);
    expect(input.read()).toEqual({ forward: 0, right: 0, run: false });
    expect(pad.classList.contains("active")).toBe(false);
  } finally {
    input.dispose();
  }
});

it("allows a retry and awards a single star for each lesson", async () => {
  const day = new SchoolDay();
  day.startLesson();
  const dialog = createRef<HTMLDialogElement>();
  const render = () =>
    act(() =>
      root.render(
        <Classroom
          period={day.report("main", 3, "main-3-0")}
          en={false}
          action={() => dialog.current?.showModal()}
          dialog={dialog}
          sound={false}
          toggle={() => {}}
        />,
      ),
    );
  await render();
  const click = async (selector: string) =>
    act(() => host.querySelector<HTMLButtonElement>(selector)?.click());
  await click(".lesson-action");
  expect(dialog.current?.open).toBe(true);
  await click(".answers button:first-child");
  expect(host.querySelector("[role=status]")?.textContent).toContain("再試");
  await click(".answers button:nth-child(2)");
  expect(host.querySelector(".school-time b")?.textContent).toContain("1");
  expect(host.querySelectorAll(".answers button:disabled")).toHaveLength(3);
  dialog.current?.close();
  day.advance(60);
  day.startLesson();
  await render();
  expect(host.querySelectorAll(".answers button:disabled")).toHaveLength(0);
  expect(host.querySelector(".school-time b")?.textContent).toContain("1");
});

it("keeps a single memory per encounter per day and remembers the choice after reopening", async () => {
  const day = new SchoolDay();
  day.startLesson();
  day.next();
  const dialog = createRef<HTMLDialogElement>();
  const render = () =>
    act(() =>
      root.render(
        <Classroom
          period={day.report("main", 3, "main-3-1")}
          en={false}
          action={() => dialog.current?.showModal()}
          dialog={dialog}
          sound={false}
          toggle={() => {}}
        />,
      ),
    );
  const click = async (selector: string) =>
    act(() => host.querySelector<HTMLButtonElement>(selector)?.click());
  await render();
  await click(".door-action");
  expect(dialog.current?.open).toBe(true);
  await click(".encounter .spot");
  expect(host.querySelector(".encounter h3")?.textContent).toContain("♥ 1");
  await act(() => root.render(null));
  await render();
  expect(host.querySelector(".encounter .spot")).toBeNull();
  expect(host.querySelector(".encounter p")?.textContent).toContain("那棵樹");
  day.advance(DAY);
  await render();
  expect(host.querySelectorAll(".encounter .spot")).toHaveLength(2);
  localStorage.removeItem("spcc.memories.v1");
});
