import { OAuth2Client } from "google-auth-library";

export function createGoogleVerifier(googleClientId, createClient = (id) => new OAuth2Client(id)) {
  if (!googleClientId) {
    return {
      async verify() {
        throw new Error("GOOGLE_OAUTH_DISABLED");
      },
    };
  }

  const client = createClient(googleClientId);

  return {
    async verify(idToken) {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: googleClientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.email) {
        throw new Error("GOOGLE_EMAIL_MISSING");
      }
      return {
        email: payload.email.toLowerCase(),
      };
    },
  };
}
