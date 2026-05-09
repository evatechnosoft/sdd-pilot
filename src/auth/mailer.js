export function createNoopMailer() {
  return {
    async sendPasswordResetEmail({ email, resetToken }) {
      // Intentionally no-op in local mode; production should wire a real SMTP transport.
      return { accepted: [email], resetTokenPreview: `${resetToken.slice(0, 6)}...` };
    },
  };
}
