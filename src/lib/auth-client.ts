"use client";

import { createAuthClient } from "better-auth/react";

// Same-origin client; the server enforces everything (role is never sent from here).
export const authClient = createAuthClient();
