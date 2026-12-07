import { beforeEach, describe, expect, it } from "vitest";
import { resetErrorsForTests, useErrorStore } from "@/store/useErrorStore";

describe("useErrorStore", () => {
  beforeEach(() => resetErrorsForTests());

  it("substitui aviso de mesma key", () => {
    const store = useErrorStore.getState();
    store.push({ title: "Falha", message: "um", key: "save:A" });
    store.push({ title: "Falha", message: "dois", key: "save:A" });

    const notices = useErrorStore.getState().notices;
    expect(notices).toHaveLength(1);
    expect(notices[0].message).toBe("dois");
  });

  it("fecha um aviso e limpa por key", () => {
    const store = useErrorStore.getState();
    store.push({ title: "Falha", message: "árvore", key: "tree" });
    store.push({ title: "Falha", message: "save", key: "save:A" });

    const first = useErrorStore.getState().notices[0];
    store.dismiss(first.id);
    expect(useErrorStore.getState().notices).toHaveLength(1);

    store.clearKey("save:A");
    expect(useErrorStore.getState().notices).toHaveLength(0);
  });
});
