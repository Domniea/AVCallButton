import { App } from "sst/constructs";
import { ApiChatStack } from "./stacks/ApiChatStack";
import { ApiEventResourcesStack } from "./stacks/ApiEventResourcesStack";
import { ApiStack } from "./stacks/ApiStack";
import { CronStack } from "./stacks/CronStack";
import { StorageStack } from "./stacks/StorageStack";

export default {
  config(input: { stage?: string }) {
    return {
      name: "avcallbutton-backend",
      region: "us-east-1",
      stage: input.stage || "local",
    };
  },
  stacks(app: App) {
    // Move off nodejs22.x before AWS Lambda end of support (May 30, 2027).
    app.setDefaultFunctionProps({
      runtime: "nodejs24.x",
    });
    app.stack(StorageStack);
    app.stack(ApiStack);
    app.stack(ApiEventResourcesStack);
    app.stack(ApiChatStack);
    app.stack(CronStack);
  },
};
