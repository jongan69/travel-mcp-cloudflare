import { expect, test } from "bun:test";

import { decodeEntities } from "./html-entities.ts";

test("decodes supported entities exactly once", () => {
  expect(decodeEntities("&amp;lt;trip&amp;gt;&nbsp;&quot;x&quot;&#x27;y&#39;"))
    .toBe("&lt;trip&gt; \"x\"'y'");
});
