import * as BREVO from "@getbrevo/brevo";
import pug from "pug";
import { convert } from "html-to-text";
import path from "path";
import { $Enums } from "@prisma/client";

interface ExtraData {
  [key: string]: any;
}

export class Email {
  private to: string;
  private user?: any;
  private fromName: string;
  private fromEmail: string;
  private extraData?: ExtraData;
  private apiInstance: BREVO.TransactionalEmailsApi;

  constructor(
    email: string,
    contents: { user?: any; extraData?: ExtraData } = {}
  ) {
    this.to = email;
    this.user = contents.user || {};
    this.extraData = contents.extraData || {};
    
    // Split your "from" into name and email for the API
    this.fromName = "Wacafast";
    this.fromEmail = process.env.EMAIL_FROM || "noreply@wacafast.com";

    // Initialize Brevo API
    this.apiInstance = new BREVO.TransactionalEmailsApi();
    this.apiInstance.setApiKey(
      BREVO.TransactionalEmailsApiApiKeys.apiKey,
      process.env.BREVO_API_KEY as string // Ensure this is in your .env
    );
  }

  public async send(template: string, subject: string): Promise<void> {
    let html: string;

    try {
      const baseDir = process.env.NODE_ENV === "DEVELOPMENT" ? "src" : "dist";
      const templatePath = path.join(
        process.cwd(),
        baseDir,
        "views",
        "emails",
        `${template}.pug`
      );

      html = pug.renderFile(templatePath, {
        user: this.user,
        subject,
        ...this.extraData,
      });
    } catch (err) {
      console.error("Pug render error:", err);
      throw err;
    }

    // Prepare the Brevo Email Object
    const sendSmtpEmail = new BREVO.SendSmtpEmail();
    sendSmtpEmail.subject = subject;
    sendSmtpEmail.htmlContent = html;
    sendSmtpEmail.textContent = convert(html);
    sendSmtpEmail.sender = { name: this.fromName, email: this.fromEmail };
    sendSmtpEmail.to = [{ email: this.to }];

    try {
      await this.apiInstance.sendTransacEmail(sendSmtpEmail);
      console.log(`✅ Email sent via API to ${this.to}`);
    } catch (error: any) {
      console.error("🔥 Brevo API Error:", error.response?.body || error);
      throw error;
    }
  }
}





















// import nodemailer, { Transporter } from "nodemailer";
// import pug from "pug";
// import { convert } from "html-to-text";
// import path from "path";
// import { $Enums } from "@prisma/client";

// interface ExtraData {
//   [key: string]: any;
// }

// export class Email {
//   static send(email: string, arg1: string, arg2: { user: { id: number; email: string; password: string | null; first_name: string; last_name: string; googleId: string | null; role: $Enums.UserRole; isActive: boolean; isVerified: boolean; lastLogin: Date | null; otpCode: string | null; otpExpiresAt: Date | null; tokenIssuedAt: Date; createdAt: Date; updatedAt: Date; }; }) {
//       throw new Error('Method not implemented.');
//   }
//   private to: string;
//   private user?: any;
//   private from: string;
//   private extraData?: ExtraData | undefined;

//   constructor(
//     email: string,
//     contents: { user?: any; extraData?: ExtraData } = {}
//   ) {
//     this.to = email;
//     this.user = contents.user || {};
//     this.extraData = contents.extraData || {};
//     this.from = `Wacafast <${process.env.EMAIL_FROM}>`;
//   }

//   private newTransport(): Transporter {
//     return nodemailer.createTransport({
//       host: process.env.BREVO_HOST,
//       port: Number(process.env.BREVO_PORT),
//       secure: Number(process.env.BREVO_PORT) === 465,
//       auth: {
//         user: process.env.BREVO_USERNAME,
//         pass: process.env.BREVO_PASSWORD,
//       },
//       connectionTimeout: 5000, // helps catch errors faster
//     });
//   }

//   public async send(template: string, subject: string): Promise<void> {

//     let html: string;
    
//     try {
//       // 1. Determine if we are looking in 'src' or 'dist'
//       const baseDir = process.env.NODE_ENV === 'DEVELOPMENT' ? 'src' : 'dist';

//       // 2. Build the path from the PROJECT ROOT (process.cwd())
//       const templatePath = path.join(
//         process.cwd(), 
//         baseDir, 
//         'views', 
//         'emails', 
//         `${template}.pug`
//       );

//       html = pug.renderFile(templatePath, {
//         user: this.user,
//         subject,
//         ...this.extraData,
//       });
//     } catch (err) {
//       console.error("Pug render error:", err);
//       throw err; 
//     }
//     const mailOptions = {
//       from: this.from,
//       to: this.to,
//       subject,
//       html,
//       text: convert(html),
//       attachments: []
//     };

//     await this.newTransport().sendMail(mailOptions);
//   }
// }
