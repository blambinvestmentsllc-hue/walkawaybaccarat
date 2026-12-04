import { handle } from "./auth-core.js";

export default {
  async fetch(request, env) {
    return handle(request, env);
  }
};
