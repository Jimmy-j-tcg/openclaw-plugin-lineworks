import { describe, expect, it } from "vitest";
import { parseDmBotNos, stripMentionTokens } from "./mentions.js";

describe("parseDmBotNos", () => {
  it("extracts botNo from each <dm> token in order", () => {
    const text =
      '<dm botNo="12270627">@吉米克勞巴</dm> <dm botNo="11520938">@學妹</dm> <dm botNo="12473471">@學弟</dm> Hello';
    expect(parseDmBotNos(text)).toEqual(["12270627", "11520938", "12473471"]);
  });

  it("returns [] when there are no mention tokens", () => {
    expect(parseDmBotNos("just plain text @notatoken")).toEqual([]);
  });

  it("ignores attribute order and extra attributes", () => {
    const text = '<dm foo="x" botNo="999" bar="y">@A</dm>';
    expect(parseDmBotNos(text)).toEqual(["999"]);
  });
});

describe("stripMentionTokens", () => {
  it("removes <dm> tokens and trims the leftover body", () => {
    const text =
      '<dm botNo="1">@A</dm> <dm botNo="2">@B</dm> Hello 大家，請自我介紹';
    expect(stripMentionTokens(text)).toBe("Hello 大家，請自我介紹");
  });

  it("preserves newlines in the human content", () => {
    const text = '<dm botNo="1">@A</dm>\nHello\n大家';
    expect(stripMentionTokens(text)).toBe("Hello\n大家");
  });

  it("leaves text without tokens unchanged (modulo trim)", () => {
    expect(stripMentionTokens("  Hello  ")).toBe("Hello");
  });
});
