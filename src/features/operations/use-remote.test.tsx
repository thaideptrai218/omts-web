// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useRemote } from "./ui";
import { useStickyRemote } from "@/features/farming-management/use-sticky-remote";

afterEach(cleanup);
const broken = async (): Promise<never> => { throw new Error("network layer blew up"); };

function Plain() {
  const remote = useRemote(broken);
  return <p>{remote.loading ? "loading" : remote.error ? "failed" : "done"}</p>;
}
function Sticky() {
  const remote = useStickyRemote(broken);
  return <p>{remote.loading ? "loading" : remote.error ? "failed" : "done"}</p>;
}

it("useRemote leaves the loading state when the loader throws", async () => {
  render(<Plain />);
  await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
});
it("useStickyRemote leaves the loading state when the loader throws", async () => {
  render(<Sticky />);
  await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
});
