import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminAuth } from "@/lib/firebase/admin";
import {
  getRoleHomePath,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth/rbac";
import { loadAuthSessionForUid } from "@/lib/auth/session";

const createSessionSchema = z.object({
  idToken: z.string().min(10, "Missing Firebase ID token."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = createSessionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid session request payload." },
        { status: 400 },
      );
    }

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);
    const sessionProfile = await loadAuthSessionForUid(decoded.uid);

    if (!sessionProfile) {
      return NextResponse.json(
        {
          error:
            "Your account is not provisioned with an active MarkLab membership. Contact the administrator.",
        },
        { status: 403 },
      );
    }

    const sessionCookie = await adminAuth.createSessionCookie(
      parsed.data.idToken,
      {
        expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
      },
    );

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return NextResponse.json({
      ok: true,
      redirectTo: getRoleHomePath(sessionProfile.primaryRole),
      session: {
        uid: sessionProfile.uid,
        email: sessionProfile.email,
        displayName: sessionProfile.displayName,
        primaryRole: sessionProfile.primaryRole,
        roles: sessionProfile.roles,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to verify login.";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const existingCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (existingCookie) {
    try {
      const adminAuth = getAdminAuth();
      const decoded = await adminAuth.verifySessionCookie(existingCookie);
      await adminAuth.revokeRefreshTokens(decoded.uid);
    } catch {
      // Clear cookie even if session token is already expired/invalid.
    }
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
  return NextResponse.json({ ok: true });
}
