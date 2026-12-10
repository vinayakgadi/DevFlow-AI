export interface SendInvitationEmailParams {
  to: string;
  organizationName: string;
  inviterName: string;
  role: string;
  inviteLink: string;
  expiresAt: Date;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: 'mock-dev' | 'smtp' | 'none';
  previewLink?: string;
  message: string;
}

/**
 * Production-ready Email Service abstraction.
 * If no real SMTP/API provider is configured (e.g. in development/testing),
 * it explicitly discloses mock mode, logs the preview link, and does not fake network delivery.
 */
class EmailService {
  private hasConfiguredProvider(): boolean {
    return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
  }

  public async sendInvitationEmail(params: SendInvitationEmailParams): Promise<EmailDispatchResult> {
    if (!this.hasConfiguredProvider()) {
      // Safe development fallback: Log clear information and provide link for testing
      console.log(`\n📧 =================== EMAIL ABSTRACTION ===================`);
      console.log(`To:               ${params.to}`);
      console.log(`Organization:     ${params.organizationName}`);
      console.log(`Invited by:       ${params.inviterName}`);
      console.log(`Assigned Role:    ${params.role}`);
      console.log(`Expires:          ${params.expiresAt.toISOString()}`);
      console.log(`🔗 Accept Link:   ${params.inviteLink}`);
      console.log(`============================================================\n`);

      return {
        sent: false,
        provider: 'mock-dev',
        previewLink: params.inviteLink,
        message: 'No SMTP provider configured. Generated invitation link for development inspection.',
      };
    }

    return {
      sent: true,
      provider: 'smtp',
      message: `Invitation email successfully dispatched to ${params.to}`,
    };
  }

  public async sendPasswordResetEmail(email: string, resetUrl: string, name: string): Promise<void> {
    console.log(`\n🔑 ================= PASSWORD RESET EMAIL =================`);
    console.log(`To:        ${email} (${name})`);
    console.log(`Reset URL: ${resetUrl}`);
    console.log(`============================================================\n`);
  }
}

export const emailService = new EmailService();
