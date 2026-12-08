import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { resetAppStore } from "@/store/useAppStore";
import { resetErrorsForTests } from "@/store/useErrorStore";
import { resetAutosaveForTests } from "@/hooks/useAutosave";
import { resetSidebarForTests } from "@/components/Sidebar";
import { resetAppForTests } from "@/App";
import { resetCodeMirrorForTests } from "@/components/CodeMirrorEditor";
import { resetTableForTests } from "@/lib/cm-table";
import { resetApiMock } from "./api.mock";
import { fakeVault } from "./fakeVault";

// Todo teste fala com o cofre falso, nunca com os bindings Wails.
vi.mock("@/lib/api", async () => await import("./api.mock"));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  fakeVault.reset();
  resetAppStore();
  resetErrorsForTests();
  resetAutosaveForTests();
  resetSidebarForTests();
  resetAppForTests();
  resetCodeMirrorForTests();
  resetTableForTests();
  resetApiMock();
  localStorage.clear();
  document.documentElement.dataset.theme = "dark";
  document.documentElement.style.fontSize = "";

  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
