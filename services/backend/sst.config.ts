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
    app.stack(StorageStack);
    // One HTTP API; route Lambdas split across stacks for the 500 CFN resource cap.
    app.stack(ApiStack);
    app.stack(ApiEventResourcesStack);
    app.stack(ApiChatStack);
    app.stack(CronStack);
  },
};
