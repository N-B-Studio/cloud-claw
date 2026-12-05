import type { AgentTool } from "@earendil-works/pi-agent-core";

const temperatureParameters = {
  type: "object",
  properties: {},
  required: [],
  additionalProperties: false,
};

export const temperatureTool: AgentTool<typeof temperatureParameters> = {
  name: "getTemperature",
  label: "Read temperature",
  description: "Read the simulated office temperature in Celsius.",
  parameters: temperatureParameters,

  execute: async () => {
    const data = {
      temperature: 29,
      unit: "celsius",
      source: "simulated",
    };

    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      details: data,
    };
  },
};

const fanParameters = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
  },
  required: ["enabled"],
  additionalProperties: false,
};

let fanOn = false;

export const fanTool: AgentTool<typeof fanParameters> = {
  name: "setFan",
  label: "Set fan",
  description: "Turn the simulated office fan on or off.",
  parameters: fanParameters,

  execute: async (_toolCallId, params) => {
    // 普通 JSON Schema 在这里不提供精确的 TS 参数推断。
    if (
      typeof params !== "object" ||
      params === null ||
      !("enabled" in params) ||
      typeof params.enabled !== "boolean"
    ) {
      throw new Error("Expected { enabled: boolean }");
    }

    fanOn = params.enabled;

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ fanOn, source: "simulated" }),
        },
      ],
      details: { fanOn },
    };
  },
};