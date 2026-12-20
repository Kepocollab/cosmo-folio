import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderInline } from "./markdownHelpers";

describe("markdownHelpers renderInline", () => {
  it("renders safe http/https links including balanced parentheses in URLs", () => {
    const html = renderToStaticMarkup(
      renderInline("See [Heap](https://en.wikipedia.org/wiki/Heap_(data_structure)) for proof.", "t"),
    );
    expect(html).toContain('href="https://en.wikipedia.org/wiki/Heap_(data_structure)"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain(">Heap</a> for proof.");
  });

  it("refuses unsafe schemes like javascript: and preserves literal text", () => {
    const html = renderToStaticMarkup(renderInline("Avoid [click](javascript:alert(1)).", "s"));
    expect(html).not.toContain("<a ");
    expect(html).toContain("[click](javascript:alert(1))");
  });

  it("renders inline links nested inside bold formatting", () => {
    const html = renderToStaticMarkup(renderInline("**[Docs](https://example.org/docs)**", "b"));
    expect(html).toContain("<strong");
    expect(html).toContain('href="https://example.org/docs"');
  });
});
