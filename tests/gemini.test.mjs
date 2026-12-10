import test from "node:test";
import assert from "node:assert/strict";
import { chooseOffer } from "../server/agents.mjs";
import { seed } from "../server/seed.mjs";
import { fleetTool, supplyTool, routingTool } from "../server/domain.mjs";
test("Gemini decisions resolve only to known offers and invalid decisions fall back", async (t) => {
  const s = seed(),
    offers = routingTool(s, supplyTool(s), fleetTool(s)),
    key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "unit-test-only";
  try {
    const mock = t.mock.method(globalThis, "fetch", async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    key: offers[1].key,
                    factor: "route cost",
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
    const valid = await chooseOffer(s, offers);
    assert.equal(valid.mode, "Gemini");
    assert.equal(valid.offer, offers[1]);
    mock.mock.mockImplementation(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: '{"key":"fictional","factor":"route cost"}' }],
            },
          },
        ],
      }),
    );
    const invalid = await chooseOffer(s, offers);
    assert.equal(invalid.mode, "Deterministic");
    assert.equal(invalid.offer, offers[0]);
  } finally {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  }
});
