"use client";

import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin client; the server enforces everything (role is never sent from here).
export const authClient = createAuthClient({ plugins: [anonymousClient()] });
